const express = require('express');
const Quiz = require('../models/Quiz');
const Result = require('../models/Result');
const User = require('../models/User');
const { auth, adminAuth, optionalAuth } = require('../middleware/auth');

const router = express.Router();

// @route   GET /api/quizzes
// @desc    Get all published quizzes
// @access  Public
router.get('/', optionalAuth, async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      category,
      difficulty,
      search,
      sortBy = 'createdAt',
      sortOrder = 'desc'
    } = req.query;

    const query = { isPublished: true, isActive: true };

    // Add filters
    if (category) query.category = category;
    if (difficulty) query.difficulty = difficulty;
    if (search) {
      query.$or = [
        { title: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } },
        { tags: { $in: [new RegExp(search, 'i')] } }
      ];
    }

    // Check date availability
    const now = new Date();
    query.startDate = { $lte: now };
    query.$or = [
      { endDate: { $exists: false } },
      { endDate: { $gte: now } }
    ];

    const options = {
      page: parseInt(page),
      limit: parseInt(limit),
      sort: { [sortBy]: sortOrder === 'desc' ? -1 : 1 },
      populate: {
        path: 'createdBy',
        select: 'username firstName lastName'
      }
    };

    const quizzes = await Quiz.find(query)
      .populate(options.populate)
      .sort(options.sort)
      .limit(options.limit * 1)
      .skip((options.page - 1) * options.limit);

    const total = await Quiz.countDocuments(query);

    // Remove sensitive information and add user-specific data
    const sanitizedQuizzes = await Promise.all(quizzes.map(async (quiz) => {
      const quizObj = quiz.toObject();
      
      // Remove questions details for listing
      quizObj.questions = undefined;
      
      // Add user attempt info if authenticated
      if (req.user) {
        const userResult = await Result.findOne({
          user: req.user.id,
          quiz: quiz._id
        }).sort({ completedAt: -1 });
        
        quizObj.userAttempts = userResult ? 1 : 0;
        quizObj.userBestScore = userResult ? userResult.percentage : null;
      }
      
      return quizObj;
    }));

    res.json({
      quizzes: sanitizedQuizzes,
      pagination: {
        current: options.page,
        pages: Math.ceil(total / options.limit),
        total,
        hasNext: options.page < Math.ceil(total / options.limit),
        hasPrev: options.page > 1
      }
    });
  } catch (error) {
    console.error('Get quizzes error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   GET /api/quizzes/categories
// @desc    Get all quiz categories
// @access  Public
router.get('/categories', async (req, res) => {
  try {
    const categories = await Quiz.distinct('category', { isPublished: true, isActive: true });
    res.json({ categories });
  } catch (error) {
    console.error('Get categories error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   GET /api/quizzes/admin
// @desc    Get all quizzes for admin
// @access  Private (Admin only)
router.get('/admin', auth, adminAuth, async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      category,
      difficulty,
      search,
      status = 'all'
    } = req.query;

    const query = {};

    // Add filters
    if (category) query.category = category;
    if (difficulty) query.difficulty = difficulty;
    if (search) {
      query.$or = [
        { title: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } }
      ];
    }

    // Status filter
    if (status === 'published') query.isPublished = true;
    if (status === 'draft') query.isPublished = false;
    if (status === 'active') query.isActive = true;
    if (status === 'inactive') query.isActive = false;

    const options = {
      page: parseInt(page),
      limit: parseInt(limit),
      sort: { createdAt: -1 },
      populate: {
        path: 'createdBy',
        select: 'username firstName lastName'
      }
    };

    const quizzes = await Quiz.find(query)
      .populate(options.populate)
      .sort(options.sort)
      .limit(options.limit * 1)
      .skip((options.page - 1) * options.limit);

    const total = await Quiz.countDocuments(query);

    res.json({
      quizzes,
      pagination: {
        current: options.page,
        pages: Math.ceil(total / options.limit),
        total
      }
    });
  } catch (error) {
    console.error('Get admin quizzes error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   GET /api/quizzes/:id
// @desc    Get quiz by ID
// @access  Public
router.get('/:id', optionalAuth, async (req, res) => {
  try {
    const quiz = await Quiz.findById(req.params.id)
      .populate('createdBy', 'username firstName lastName');

    if (!quiz) {
      return res.status(404).json({ message: 'Quiz not found' });
    }

    // Check if quiz is accessible
    if (!quiz.isPublished || !quiz.isActive) {
      if (!req.user || req.user.role !== 'admin') {
        return res.status(403).json({ message: 'Quiz not available' });
      }
    }

    // Check date availability
    const now = new Date();
    if (quiz.startDate > now || (quiz.endDate && quiz.endDate < now)) {
      if (!req.user || req.user.role !== 'admin') {
        return res.status(403).json({ message: 'Quiz not available at this time' });
      }
    }

    const quizObj = quiz.toObject();

    // Add user attempt info if authenticated
    if (req.user) {
      const userResults = await Result.find({
        user: req.user.id,
        quiz: quiz._id
      }).sort({ completedAt: -1 });

      quizObj.userAttempts = userResults.length;
      quizObj.userBestScore = userResults.length > 0 ? Math.max(...userResults.map(r => r.percentage)) : null;
      quizObj.canAttempt = userResults.length < quiz.maxAttempts;
    }

    res.json({ quiz: quizObj });
  } catch (error) {
    console.error('Get quiz error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   GET /api/quizzes/:id/take
// @desc    Get quiz for taking (without answers)
// @access  Private
router.get('/:id/take', auth, async (req, res) => {
  try {
    const quiz = await Quiz.findById(req.params.id);

    if (!quiz) {
      return res.status(404).json({ message: 'Quiz not found' });
    }

    // Check if quiz is accessible
    if (!quiz.isPublished || !quiz.isActive) {
      return res.status(403).json({ message: 'Quiz not available' });
    }

    // Check date availability
    const now = new Date();
    if (quiz.startDate > now || (quiz.endDate && quiz.endDate < now)) {
      return res.status(403).json({ message: 'Quiz not available at this time' });
    }

    // Check attempt limit
    const userAttempts = await Result.countDocuments({
      user: req.user.id,
      quiz: quiz._id
    });

    if (userAttempts >= quiz.maxAttempts) {
      return res.status(403).json({ message: 'Maximum attempts reached' });
    }

    // Get quiz without answers
    const quizForTaking = quiz.getQuizForTaking();

    res.json({
      quiz: quizForTaking,
      attemptNumber: userAttempts + 1
    });
  } catch (error) {
    console.error('Get quiz for taking error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   POST /api/quizzes
// @desc    Create a new quiz
// @access  Private (Admin only)
router.post('/', auth, adminAuth, async (req, res) => {
  try {
    const quizData = {
      ...req.body,
      createdBy: req.user.id
    };

    const quiz = new Quiz(quizData);
    await quiz.save();

    await quiz.populate('createdBy', 'username firstName lastName');

    res.status(201).json({
      message: 'Quiz created successfully',
      quiz
    });
  } catch (error) {
    console.error('Create quiz error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   PUT /api/quizzes/:id
// @desc    Update quiz
// @access  Private (Admin only)
router.put('/:id', auth, adminAuth, async (req, res) => {
  try {
    const quiz = await Quiz.findById(req.params.id);

    if (!quiz) {
      return res.status(404).json({ message: 'Quiz not found' });
    }

    // Update quiz
    Object.assign(quiz, req.body);
    await quiz.save();

    await quiz.populate('createdBy', 'username firstName lastName');

    res.json({
      message: 'Quiz updated successfully',
      quiz
    });
  } catch (error) {
    console.error('Update quiz error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   DELETE /api/quizzes/:id
// @desc    Delete quiz
// @access  Private (Admin only)
router.delete('/:id', auth, adminAuth, async (req, res) => {
  try {
    const quiz = await Quiz.findById(req.params.id);

    if (!quiz) {
      return res.status(404).json({ message: 'Quiz not found' });
    }

    // Check if quiz has results
    const hasResults = await Result.exists({ quiz: quiz._id });
    
    if (hasResults) {
      // Soft delete - just deactivate
      quiz.isActive = false;
      await quiz.save();
      res.json({ message: 'Quiz deactivated successfully' });
    } else {
      // Hard delete if no results
      await Quiz.findByIdAndDelete(req.params.id);
      res.json({ message: 'Quiz deleted successfully' });
    }
  } catch (error) {
    console.error('Delete quiz error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   POST /api/quizzes/:id/publish
// @desc    Publish/unpublish quiz
// @access  Private (Admin only)
router.post('/:id/publish', auth, adminAuth, async (req, res) => {
  try {
    const { isPublished } = req.body;
    const quiz = await Quiz.findById(req.params.id);

    if (!quiz) {
      return res.status(404).json({ message: 'Quiz not found' });
    }

    quiz.isPublished = isPublished;
    await quiz.save();

    res.json({
      message: `Quiz ${isPublished ? 'published' : 'unpublished'} successfully`,
      quiz
    });
  } catch (error) {
    console.error('Publish quiz error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;

