const express = require('express');
const mongoose = require('mongoose');
const Quiz = require('../models/Quiz');
const Result = require('../models/Result');
const User = require('../models/User');
const { auth, adminAuth } = require('../middleware/auth');

const router = express.Router();

// @route   POST /api/results/submit
// @desc    Submit quiz answers and calculate score
// @access  Private
router.post('/submit', auth, async (req, res) => {
  try {
    const { quizId, answers, timeSpent, startedAt } = req.body;

    const quiz = await Quiz.findById(quizId);
    if (!quiz) {
      return res.status(404).json({ message: 'Quiz not found' });
    }

    // Check if quiz is accessible
    if (!quiz.isPublished || !quiz.isActive) {
      return res.status(403).json({ message: 'Quiz not available' });
    }

    // Check attempt limit
    const userAttempts = await Result.countDocuments({
      user: req.user.id,
      quiz: quizId
    });

    if (userAttempts >= quiz.maxAttempts) {
      return res.status(403).json({ message: 'Maximum attempts reached' });
    }

    // Calculate score
    let correctAnswers = 0;
    let earnedPoints = 0;
    const totalPoints = quiz.totalPoints;
    const processedAnswers = [];

    answers.forEach(answer => {
      const question = quiz.questions.id(answer.questionId);
      if (!question) return;

      let isCorrect = false;
      let pointsEarned = 0;

      if (question.type === 'multiple-choice') {
        const selectedOption = question.options.id(answer.selectedAnswer);
        if (selectedOption && selectedOption.isCorrect) {
          isCorrect = true;
          pointsEarned = question.points;
        }
      } else if (question.type === 'true-false') {
        const selectedOption = question.options.id(answer.selectedAnswer);
        if (selectedOption && selectedOption.isCorrect) {
          isCorrect = true;
          pointsEarned = question.points;
        }
      } else if (question.type === 'short-answer') {
        const userAnswer = answer.selectedAnswer.toString().toLowerCase().trim();
        const correctAnswer = question.correctAnswer.toLowerCase().trim();
        if (userAnswer === correctAnswer) {
          isCorrect = true;
          pointsEarned = question.points;
        }
      }

      if (isCorrect) {
        correctAnswers++;
        earnedPoints += pointsEarned;
      }

      processedAnswers.push({
        questionId: answer.questionId,
        selectedAnswer: answer.selectedAnswer,
        isCorrect,
        pointsEarned,
        timeSpent: answer.timeSpent || 0
      });
    });

    const percentage = totalPoints > 0 ? Math.round((earnedPoints / totalPoints) * 100) : 0;
    const isPassed = percentage >= quiz.passingScore;

    // Create result
    const result = new Result({
      user: req.user.id,
      quiz: quizId,
      answers: processedAnswers,
      score: percentage,
      percentage,
      totalPoints,
      earnedPoints,
      totalQuestions: quiz.questions.length,
      correctAnswers,
      timeSpent: timeSpent || 0,
      timeLimit: quiz.timeLimit,
      isPassed,
      attemptNumber: userAttempts + 1,
      startedAt: new Date(startedAt),
      completedAt: new Date(),
      ipAddress: req.ip,
      userAgent: req.get('User-Agent')
    });

    await result.save();

    // Update quiz statistics
    quiz.totalAttempts += 1;
    const allResults = await Result.find({ quiz: quizId });
    quiz.averageScore = allResults.reduce((sum, r) => sum + r.percentage, 0) / allResults.length;
    await quiz.save();

    // Update user statistics
    const user = await User.findById(req.user.id);
    const userResults = await Result.find({ user: req.user.id });
    user.totalQuizzesTaken = userResults.length;
    user.averageScore = userResults.reduce((sum, r) => sum + r.percentage, 0) / userResults.length;
    await user.save();

    // Populate result for response
    await result.populate('quiz', 'title description category difficulty');

    res.status(201).json({
      message: 'Quiz submitted successfully',
      result: {
        id: result._id,
        score: result.percentage,
        earnedPoints: result.earnedPoints,
        totalPoints: result.totalPoints,
        correctAnswers: result.correctAnswers,
        totalQuestions: result.totalQuestions,
        timeSpent: result.timeSpent,
        isPassed: result.isPassed,
        attemptNumber: result.attemptNumber,
        completedAt: result.completedAt,
        quiz: result.quiz
      }
    });
  } catch (error) {
    console.error('Submit quiz error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   GET /api/results/user
// @desc    Get user's quiz results
// @access  Private
router.get('/user', auth, async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      quizId,
      sortBy = 'completedAt',
      sortOrder = 'desc'
    } = req.query;

    const query = { user: req.user.id };
    if (quizId) query.quiz = quizId;

    const options = {
      page: parseInt(page),
      limit: parseInt(limit),
      sort: { [sortBy]: sortOrder === 'desc' ? -1 : 1 },
      populate: {
        path: 'quiz',
        select: 'title description category difficulty totalPoints'
      }
    };

    const results = await Result.find(query)
      .populate(options.populate)
      .sort(options.sort)
      .limit(options.limit * 1)
      .skip((options.page - 1) * options.limit);

    const total = await Result.countDocuments(query);

    res.json({
      results,
      pagination: {
        current: options.page,
        pages: Math.ceil(total / options.limit),
        total
      }
    });
  } catch (error) {
    console.error('Get user results error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   GET /api/results/:id
// @desc    Get detailed result by ID
// @access  Private
router.get('/:id', auth, async (req, res) => {
  try {
    const result = await Result.findById(req.params.id)
      .populate('quiz')
      .populate('user', 'username firstName lastName');

    if (!result) {
      return res.status(404).json({ message: 'Result not found' });
    }

    // Check access permissions
    if (result.user._id.toString() !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Access denied' });
    }

    res.json({ result });
  } catch (error) {
    console.error('Get result error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   GET /api/results/quiz/:quizId
// @desc    Get all results for a specific quiz (Admin only)
// @access  Private (Admin only)
router.get('/quiz/:quizId', auth, adminAuth, async (req, res) => {
  try {
    const {
      page = 1,
      limit = 20,
      sortBy = 'completedAt',
      sortOrder = 'desc'
    } = req.query;

    const query = { quiz: req.params.quizId };

    const options = {
      page: parseInt(page),
      limit: parseInt(limit),
      sort: { [sortBy]: sortOrder === 'desc' ? -1 : 1 },
      populate: {
        path: 'user',
        select: 'username firstName lastName email'
      }
    };

    const results = await Result.find(query)
      .populate(options.populate)
      .sort(options.sort)
      .limit(options.limit * 1)
      .skip((options.page - 1) * options.limit);

    const total = await Result.countDocuments(query);

    // Calculate statistics
    const stats = await Result.aggregate([
      { $match: { quiz: mongoose.Types.ObjectId(req.params.quizId) } },
      {
        $group: {
          _id: null,
          averageScore: { $avg: '$percentage' },
          highestScore: { $max: '$percentage' },
          lowestScore: { $min: '$percentage' },
          totalAttempts: { $sum: 1 },
          passedCount: {
            $sum: { $cond: ['$isPassed', 1, 0] }
          }
        }
      }
    ]);

    res.json({
      results,
      pagination: {
        current: options.page,
        pages: Math.ceil(total / options.limit),
        total
      },
      statistics: stats[0] || {
        averageScore: 0,
        highestScore: 0,
        lowestScore: 0,
        totalAttempts: 0,
        passedCount: 0
      }
    });
  } catch (error) {
    console.error('Get quiz results error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   GET /api/results/analytics/overview
// @desc    Get analytics overview (Admin only)
// @access  Private (Admin only)
router.get('/analytics/overview', auth, adminAuth, async (req, res) => {
  try {
    const { period = '30' } = req.query;
    const days = parseInt(period);
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    // Total statistics
    const totalStats = await Result.aggregate([
      {
        $group: {
          _id: null,
          totalAttempts: { $sum: 1 },
          averageScore: { $avg: '$percentage' },
          totalUsers: { $addToSet: '$user' }
        }
      },
      {
        $project: {
          totalAttempts: 1,
          averageScore: { $round: ['$averageScore', 1] },
          totalUsers: { $size: '$totalUsers' }
        }
      }
    ]);

    // Period statistics
    const periodStats = await Result.aggregate([
      { $match: { completedAt: { $gte: startDate } } },
      {
        $group: {
          _id: null,
          periodAttempts: { $sum: 1 },
          periodAverageScore: { $avg: '$percentage' },
          periodUsers: { $addToSet: '$user' }
        }
      },
      {
        $project: {
          periodAttempts: 1,
          periodAverageScore: { $round: ['$periodAverageScore', 1] },
          periodUsers: { $size: '$periodUsers' }
        }
      }
    ]);

    // Daily activity
    const dailyActivity = await Result.aggregate([
      { $match: { completedAt: { $gte: startDate } } },
      {
        $group: {
          _id: {
            $dateToString: { format: '%Y-%m-%d', date: '$completedAt' }
          },
          attempts: { $sum: 1 },
          averageScore: { $avg: '$percentage' }
        }
      },
      { $sort: { _id: 1 } }
    ]);

    // Popular quizzes
    const popularQuizzes = await Result.aggregate([
      { $match: { completedAt: { $gte: startDate } } },
      {
        $group: {
          _id: '$quiz',
          attempts: { $sum: 1 },
          averageScore: { $avg: '$percentage' }
        }
      },
      { $sort: { attempts: -1 } },
      { $limit: 5 },
      {
        $lookup: {
          from: 'quizzes',
          localField: '_id',
          foreignField: '_id',
          as: 'quiz'
        }
      },
      { $unwind: '$quiz' },
      {
        $project: {
          title: '$quiz.title',
          category: '$quiz.category',
          attempts: 1,
          averageScore: { $round: ['$averageScore', 1] }
        }
      }
    ]);

    res.json({
      total: totalStats[0] || { totalAttempts: 0, averageScore: 0, totalUsers: 0 },
      period: periodStats[0] || { periodAttempts: 0, periodAverageScore: 0, periodUsers: 0 },
      dailyActivity,
      popularQuizzes
    });
  } catch (error) {
    console.error('Get analytics error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;

