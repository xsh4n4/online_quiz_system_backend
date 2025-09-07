const express = require('express');
const Result = require('../models/Result');
const Quiz = require('../models/Quiz');
const { optionalAuth } = require('../middleware/auth');
const mongoose = require('mongoose');

const router = express.Router();

// @route   GET /api/leaderboard/quiz/:quizId
// @desc    Get leaderboard for a specific quiz
// @access  Public
router.get('/quiz/:quizId', optionalAuth, async (req, res) => {
  try {
    const { limit = 10 } = req.query;
    const quizId = req.params.quizId;

    // Check if quiz exists and is accessible
    const quiz = await Quiz.findById(quizId);
    if (!quiz) {
      return res.status(404).json({ message: 'Quiz not found' });
    }

    if (!quiz.isPublished || !quiz.isActive) {
      return res.status(403).json({ message: 'Quiz not available' });
    }

    // Get leaderboard using the static method
    const leaderboard = await Result.aggregate([
      { 
        $match: { 
          quiz: new mongoose.Types.ObjectId(quizId), 
          isCompleted: true 
        } 
      },
      {
        $group: {
          _id: '$user',
          bestScore: { $max: '$percentage' },
          bestResult: { $first: '$$ROOT' },
          totalAttempts: { $sum: 1 },
          lastAttempt: { $max: '$completedAt' },
          bestTimeSpent: { $min: '$timeSpent' }
        }
      },
      { $sort: { bestScore: -1, bestTimeSpent: 1, lastAttempt: 1 } },
      { $limit: parseInt(limit) },
      {
        $lookup: {
          from: 'users',
          localField: '_id',
          foreignField: '_id',
          as: 'user'
        }
      },
      { $unwind: '$user' },
      {
        $project: {
          user: {
            _id: '$user._id',
            username: '$user.username',
            firstName: '$user.firstName',
            lastName: '$user.lastName',
            avatar: '$user.avatar'
          },
          score: '$bestScore',
          totalAttempts: 1,
          lastAttempt: 1,
          timeSpent: '$bestTimeSpent',
          earnedPoints: '$bestResult.earnedPoints',
          totalPoints: '$bestResult.totalPoints',
          rank: { $literal: 0 } // Will be set below
        }
      }
    ]);

    // Add rank numbers
    leaderboard.forEach((entry, index) => {
      entry.rank = index + 1;
    });

    // Get current user's position if authenticated
    let userPosition = null;
    if (req.user) {
      const userResult = await Result.findOne({
        user: req.user.id,
        quiz: quizId
      }).sort({ percentage: -1, timeSpent: 1, completedAt: 1 });

      if (userResult) {
        const betterResults = await Result.aggregate([
          { 
            $match: { 
              quiz: new mongoose.Types.ObjectId(quizId), 
              isCompleted: true 
            } 
          },
          {
            $group: {
              _id: '$user',
              bestScore: { $max: '$percentage' },
              bestTimeSpent: { $min: '$timeSpent' },
              lastAttempt: { $max: '$completedAt' }
            }
          },
          {
            $match: {
              $or: [
                { bestScore: { $gt: userResult.percentage } },
                { 
                  bestScore: userResult.percentage,
                  bestTimeSpent: { $lt: userResult.timeSpent }
                },
                {
                  bestScore: userResult.percentage,
                  bestTimeSpent: userResult.timeSpent,
                  lastAttempt: { $lt: userResult.completedAt }
                }
              ]
            }
          },
          { $count: 'count' }
        ]);

        userPosition = {
          rank: (betterResults[0]?.count || 0) + 1,
          score: userResult.percentage,
          timeSpent: userResult.timeSpent,
          earnedPoints: userResult.earnedPoints,
          totalPoints: userResult.totalPoints,
          totalAttempts: await Result.countDocuments({
            user: req.user.id,
            quiz: quizId
          })
        };
      }
    }

    // Get quiz statistics
    const stats = await Result.aggregate([
      { $match: { quiz: new mongoose.Types.ObjectId(quizId), isCompleted: true } },
      {
        $group: {
          _id: null,
          totalParticipants: { $addToSet: '$user' },
          totalAttempts: { $sum: 1 },
          averageScore: { $avg: '$percentage' },
          highestScore: { $max: '$percentage' },
          lowestScore: { $min: '$percentage' }
        }
      },
      {
        $project: {
          totalParticipants: { $size: '$totalParticipants' },
          totalAttempts: 1,
          averageScore: { $round: ['$averageScore', 1] },
          highestScore: 1,
          lowestScore: 1
        }
      }
    ]);

    res.json({
      quiz: {
        id: quiz._id,
        title: quiz.title,
        category: quiz.category,
        difficulty: quiz.difficulty
      },
      leaderboard,
      userPosition,
      statistics: stats[0] || {
        totalParticipants: 0,
        totalAttempts: 0,
        averageScore: 0,
        highestScore: 0,
        lowestScore: 0
      }
    });
  } catch (error) {
    console.error('Get quiz leaderboard error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   GET /api/leaderboard/global
// @desc    Get global leaderboard
// @access  Public
router.get('/global', optionalAuth, async (req, res) => {
  try {
    const { limit = 10, period = 'all' } = req.query;

    let matchStage = { isCompleted: true };

    // Add time period filter
    if (period !== 'all') {
      const now = new Date();
      let startDate;

      switch (period) {
        case 'week':
          startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
          break;
        case 'month':
          startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
          break;
        case 'year':
          startDate = new Date(now.getTime() - 365 * 24 * 60 * 60 * 1000);
          break;
        default:
          startDate = null;
      }

      if (startDate) {
        matchStage.completedAt = { $gte: startDate };
      }
    }

    const leaderboard = await Result.aggregate([
      { $match: matchStage },
      {
        $group: {
          _id: '$user',
          averageScore: { $avg: '$percentage' },
          totalQuizzes: { $sum: 1 },
          totalPoints: { $sum: '$earnedPoints' },
          bestScore: { $max: '$percentage' },
          lastActivity: { $max: '$completedAt' }
        }
      },
      { 
        $sort: { 
          averageScore: -1, 
          totalQuizzes: -1, 
          totalPoints: -1,
          lastActivity: -1 
        } 
      },
      { $limit: parseInt(limit) },
      {
        $lookup: {
          from: 'users',
          localField: '_id',
          foreignField: '_id',
          as: 'user'
        }
      },
      { $unwind: '$user' },
      {
        $project: {
          user: {
            _id: '$user._id',
            username: '$user.username',
            firstName: '$user.firstName',
            lastName: '$user.lastName',
            avatar: '$user.avatar'
          },
          averageScore: { $round: ['$averageScore', 1] },
          totalQuizzes: 1,
          totalPoints: 1,
          bestScore: 1,
          lastActivity: 1,
          rank: { $literal: 0 } // Will be set below
        }
      }
    ]);

    // Add rank numbers
    leaderboard.forEach((entry, index) => {
      entry.rank = index + 1;
    });

    // Get current user's position if authenticated
    let userPosition = null;
    if (req.user) {
      const userStats = await Result.aggregate([
        { 
          $match: { 
            user: new mongoose.Types.ObjectId(req.user.id),
            ...matchStage
          } 
        },
        {
          $group: {
            _id: '$user',
            averageScore: { $avg: '$percentage' },
            totalQuizzes: { $sum: 1 },
            totalPoints: { $sum: '$earnedPoints' },
            bestScore: { $max: '$percentage' },
            lastActivity: { $max: '$completedAt' }
          }
        }
      ]);

      if (userStats.length > 0) {
        const userStat = userStats[0];
        
        // Count users with better stats
        const betterUsers = await Result.aggregate([
          { $match: matchStage },
          {
            $group: {
              _id: '$user',
              averageScore: { $avg: '$percentage' },
              totalQuizzes: { $sum: 1 },
              totalPoints: { $sum: '$earnedPoints' },
              lastActivity: { $max: '$completedAt' }
            }
          },
          {
            $match: {
              $or: [
                { averageScore: { $gt: userStat.averageScore } },
                { 
                  averageScore: userStat.averageScore,
                  totalQuizzes: { $gt: userStat.totalQuizzes }
                },
                {
                  averageScore: userStat.averageScore,
                  totalQuizzes: userStat.totalQuizzes,
                  totalPoints: { $gt: userStat.totalPoints }
                },
                {
                  averageScore: userStat.averageScore,
                  totalQuizzes: userStat.totalQuizzes,
                  totalPoints: userStat.totalPoints,
                  lastActivity: { $lt: userStat.lastActivity }
                }
              ]
            }
          },
          { $count: 'count' }
        ]);

        userPosition = {
          rank: (betterUsers[0]?.count || 0) + 1,
          averageScore: Math.round(userStat.averageScore * 10) / 10,
          totalQuizzes: userStat.totalQuizzes,
          totalPoints: userStat.totalPoints,
          bestScore: userStat.bestScore,
          lastActivity: userStat.lastActivity
        };
      }
    }

    // Get global statistics
    const globalStats = await Result.aggregate([
      { $match: matchStage },
      {
        $group: {
          _id: null,
          totalParticipants: { $addToSet: '$user' },
          totalAttempts: { $sum: 1 },
          averageScore: { $avg: '$percentage' },
          totalQuizzes: { $addToSet: '$quiz' }
        }
      },
      {
        $project: {
          totalParticipants: { $size: '$totalParticipants' },
          totalAttempts: 1,
          averageScore: { $round: ['$averageScore', 1] },
          totalQuizzes: { $size: '$totalQuizzes' }
        }
      }
    ]);

    res.json({
      leaderboard,
      userPosition,
      period,
      statistics: globalStats[0] || {
        totalParticipants: 0,
        totalAttempts: 0,
        averageScore: 0,
        totalQuizzes: 0
      }
    });
  } catch (error) {
    console.error('Get global leaderboard error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   GET /api/leaderboard/categories
// @desc    Get leaderboard by category
// @access  Public
router.get('/categories', optionalAuth, async (req, res) => {
  try {
    const { category, limit = 10 } = req.query;

    if (!category) {
      return res.status(400).json({ message: 'Category parameter is required' });
    }

    // Get quizzes in the category
    const quizzes = await Quiz.find({ 
      category, 
      isPublished: true, 
      isActive: true 
    }).select('_id');

    const quizIds = quizzes.map(q => q._id);

    if (quizIds.length === 0) {
      return res.json({
        category,
        leaderboard: [],
        userPosition: null,
        statistics: {
          totalParticipants: 0,
          totalAttempts: 0,
          averageScore: 0,
          totalQuizzes: 0
        }
      });
    }

    const leaderboard = await Result.aggregate([
      { 
        $match: { 
          quiz: { $in: quizIds },
          isCompleted: true 
        } 
      },
      {
        $group: {
          _id: '$user',
          averageScore: { $avg: '$percentage' },
          totalQuizzes: { $sum: 1 },
          totalPoints: { $sum: '$earnedPoints' },
          bestScore: { $max: '$percentage' },
          lastActivity: { $max: '$completedAt' }
        }
      },
      { 
        $sort: { 
          averageScore: -1, 
          totalQuizzes: -1, 
          totalPoints: -1,
          lastActivity: -1 
        } 
      },
      { $limit: parseInt(limit) },
      {
        $lookup: {
          from: 'users',
          localField: '_id',
          foreignField: '_id',
          as: 'user'
        }
      },
      { $unwind: '$user' },
      {
        $project: {
          user: {
            _id: '$user._id',
            username: '$user.username',
            firstName: '$user.firstName',
            lastName: '$user.lastName',
            avatar: '$user.avatar'
          },
          averageScore: { $round: ['$averageScore', 1] },
          totalQuizzes: 1,
          totalPoints: 1,
          bestScore: 1,
          lastActivity: 1,
          rank: { $literal: 0 }
        }
      }
    ]);

    // Add rank numbers
    leaderboard.forEach((entry, index) => {
      entry.rank = index + 1;
    });

    // Get current user's position if authenticated
    let userPosition = null;
    if (req.user) {
      const userStats = await Result.aggregate([
        { 
          $match: { 
            user: new mongoose.Types.ObjectId(req.user.id),
            quiz: { $in: quizIds },
            isCompleted: true
          } 
        },
        {
          $group: {
            _id: '$user',
            averageScore: { $avg: '$percentage' },
            totalQuizzes: { $sum: 1 },
            totalPoints: { $sum: '$earnedPoints' },
            bestScore: { $max: '$percentage' },
            lastActivity: { $max: '$completedAt' }
          }
        }
      ]);

      if (userStats.length > 0) {
        const userStat = userStats[0];
        
        const betterUsers = await Result.aggregate([
          { 
            $match: { 
              quiz: { $in: quizIds },
              isCompleted: true 
            } 
          },
          {
            $group: {
              _id: '$user',
              averageScore: { $avg: '$percentage' },
              totalQuizzes: { $sum: 1 },
              totalPoints: { $sum: '$earnedPoints' },
              lastActivity: { $max: '$completedAt' }
            }
          },
          {
            $match: {
              $or: [
                { averageScore: { $gt: userStat.averageScore } },
                { 
                  averageScore: userStat.averageScore,
                  totalQuizzes: { $gt: userStat.totalQuizzes }
                },
                {
                  averageScore: userStat.averageScore,
                  totalQuizzes: userStat.totalQuizzes,
                  totalPoints: { $gt: userStat.totalPoints }
                }
              ]
            }
          },
          { $count: 'count' }
        ]);

        userPosition = {
          rank: (betterUsers[0]?.count || 0) + 1,
          averageScore: Math.round(userStat.averageScore * 10) / 10,
          totalQuizzes: userStat.totalQuizzes,
          totalPoints: userStat.totalPoints,
          bestScore: userStat.bestScore,
          lastActivity: userStat.lastActivity
        };
      }
    }

    // Get category statistics
    const categoryStats = await Result.aggregate([
      { 
        $match: { 
          quiz: { $in: quizIds },
          isCompleted: true 
        } 
      },
      {
        $group: {
          _id: null,
          totalParticipants: { $addToSet: '$user' },
          totalAttempts: { $sum: 1 },
          averageScore: { $avg: '$percentage' }
        }
      },
      {
        $project: {
          totalParticipants: { $size: '$totalParticipants' },
          totalAttempts: 1,
          averageScore: { $round: ['$averageScore', 1] },
          totalQuizzes: { $literal: quizIds.length }
        }
      }
    ]);

    res.json({
      category,
      leaderboard,
      userPosition,
      statistics: categoryStats[0] || {
        totalParticipants: 0,
        totalAttempts: 0,
        averageScore: 0,
        totalQuizzes: quizIds.length
      }
    });
  } catch (error) {
    console.error('Get category leaderboard error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;

