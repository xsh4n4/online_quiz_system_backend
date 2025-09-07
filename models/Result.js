const mongoose = require('mongoose');

const answerSchema = new mongoose.Schema({
  questionId: {
    type: mongoose.Schema.Types.ObjectId,
    required: true
  },
  selectedAnswer: {
    type: mongoose.Schema.Types.Mixed, // Can be string, array, or ObjectId
    required: true
  },
  isCorrect: {
    type: Boolean,
    required: true
  },
  pointsEarned: {
    type: Number,
    default: 0
  },
  timeSpent: {
    type: Number, // in seconds
    default: 0
  }
});

const resultSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  quiz: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Quiz',
    required: true
  },
  answers: [answerSchema],
  score: {
    type: Number,
    required: true,
    min: 0
  },
  percentage: {
    type: Number,
    required: true,
    min: 0,
    max: 100
  },
  totalPoints: {
    type: Number,
    required: true
  },
  earnedPoints: {
    type: Number,
    required: true
  },
  totalQuestions: {
    type: Number,
    required: true
  },
  correctAnswers: {
    type: Number,
    required: true
  },
  timeSpent: {
    type: Number, // in seconds
    required: true
  },
  timeLimit: {
    type: Number, // in minutes
    required: true
  },
  isCompleted: {
    type: Boolean,
    default: true
  },
  isPassed: {
    type: Boolean,
    required: true
  },
  attemptNumber: {
    type: Number,
    required: true,
    min: 1
  },
  startedAt: {
    type: Date,
    required: true
  },
  completedAt: {
    type: Date,
    required: true
  },
  ipAddress: {
    type: String
  },
  userAgent: {
    type: String
  }
}, {
  timestamps: true
});

// Indexes for better performance
resultSchema.index({ user: 1, quiz: 1 });
resultSchema.index({ quiz: 1, score: -1 });
resultSchema.index({ user: 1, completedAt: -1 });
resultSchema.index({ quiz: 1, completedAt: -1 });
resultSchema.index({ percentage: -1 });

// Compound index for leaderboard queries
resultSchema.index({ quiz: 1, percentage: -1, completedAt: -1 });

// Virtual for duration in minutes
resultSchema.virtual('durationMinutes').get(function() {
  return Math.round(this.timeSpent / 60);
});

// Virtual for accuracy percentage
resultSchema.virtual('accuracy').get(function() {
  return this.totalQuestions > 0 ? Math.round((this.correctAnswers / this.totalQuestions) * 100) : 0;
});

// Static method to get user's best result for a quiz
resultSchema.statics.getBestResult = function(userId, quizId) {
  return this.findOne({
    user: userId,
    quiz: quizId
  }).sort({ percentage: -1, completedAt: -1 });
};

// Static method to get leaderboard for a quiz
resultSchema.statics.getLeaderboard = function(quizId, limit = 10) {
  return this.aggregate([
    { $match: { quiz: mongoose.Types.ObjectId(quizId), isCompleted: true } },
    {
      $group: {
        _id: '$user',
        bestScore: { $max: '$percentage' },
        bestResult: { $first: '$$ROOT' },
        totalAttempts: { $sum: 1 },
        lastAttempt: { $max: '$completedAt' }
      }
    },
    { $sort: { bestScore: -1, lastAttempt: 1 } },
    { $limit: limit },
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
        timeSpent: '$bestResult.timeSpent',
        earnedPoints: '$bestResult.earnedPoints',
        totalPoints: '$bestResult.totalPoints'
      }
    }
  ]);
};

// Static method to get global leaderboard
resultSchema.statics.getGlobalLeaderboard = function(limit = 10) {
  return this.aggregate([
    { $match: { isCompleted: true } },
    {
      $group: {
        _id: '$user',
        averageScore: { $avg: '$percentage' },
        totalQuizzes: { $sum: 1 },
        totalPoints: { $sum: '$earnedPoints' },
        lastActivity: { $max: '$completedAt' }
      }
    },
    { $sort: { averageScore: -1, totalQuizzes: -1, lastActivity: -1 } },
    { $limit: limit },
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
        lastActivity: 1
      }
    }
  ]);
};

// Ensure virtual fields are serialized
resultSchema.set('toJSON', {
  virtuals: true,
  transform: function(doc, ret) {
    delete ret.__v;
    return ret;
  }
});

module.exports = mongoose.model('Result', resultSchema);

