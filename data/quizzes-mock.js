const express = require('express');
const { mockQuizzes, mockCategories } = require('../mockData');

const router = express.Router();

// @route   GET /api/quizzes
// @desc    Get all published quizzes (mock version)
// @access  Public
router.get('/', async (req, res) => {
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

    let filteredQuizzes = [...mockQuizzes];

    // Apply filters
    if (category) {
      filteredQuizzes = filteredQuizzes.filter(quiz => quiz.category === category);
    }
    if (difficulty) {
      filteredQuizzes = filteredQuizzes.filter(quiz => quiz.difficulty === difficulty);
    }
    if (search) {
      const searchLower = search.toLowerCase();
      filteredQuizzes = filteredQuizzes.filter(quiz => 
        quiz.title.toLowerCase().includes(searchLower) ||
        quiz.description.toLowerCase().includes(searchLower) ||
        quiz.tags.some(tag => tag.toLowerCase().includes(searchLower))
      );
    }

    // Apply sorting
    filteredQuizzes.sort((a, b) => {
      let aVal = a[sortBy];
      let bVal = b[sortBy];
      
      if (sortBy === 'createdAt') {
        aVal = new Date(aVal);
        bVal = new Date(bVal);
      }
      
      if (sortOrder === 'desc') {
        return bVal > aVal ? 1 : -1;
      } else {
        return aVal > bVal ? 1 : -1;
      }
    });

    // Apply pagination
    const startIndex = (page - 1) * limit;
    const endIndex = startIndex + parseInt(limit);
    const paginatedQuizzes = filteredQuizzes.slice(startIndex, endIndex);

    const total = filteredQuizzes.length;
    const pages = Math.ceil(total / limit);

    res.json({
      quizzes: paginatedQuizzes,
      pagination: {
        current: parseInt(page),
        pages,
        total,
        hasNext: page < pages,
        hasPrev: page > 1
      }
    });
  } catch (error) {
    console.error('Get quizzes error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   GET /api/quizzes/categories
// @desc    Get all quiz categories (mock version)
// @access  Public
router.get('/categories', async (req, res) => {
  try {
    res.json({ categories: mockCategories });
  } catch (error) {
    console.error('Get categories error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   GET /api/quizzes/:id
// @desc    Get quiz by ID (mock version)
// @access  Public
router.get('/:id', async (req, res) => {
  try {
    const quiz = mockQuizzes.find(q => q._id === req.params.id);

    if (!quiz) {
      return res.status(404).json({ message: 'Quiz not found' });
    }

    res.json({ quiz });
  } catch (error) {
    console.error('Get quiz error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;

