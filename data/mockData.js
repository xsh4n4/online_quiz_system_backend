// Mock data for testing without MongoDB
const mockUsers = [
  {
    _id: '1',
    username: 'admin',
    email: 'admin@example.com',
    firstName: 'Admin',
    lastName: 'User',
    role: 'admin',
    totalQuizzesTaken: 5,
    averageScore: 85
  },
  {
    _id: '2',
    username: 'user',
    email: 'user@example.com',
    firstName: 'Test',
    lastName: 'User',
    role: 'user',
    totalQuizzesTaken: 3,
    averageScore: 75
  }
];

const mockQuizzes = [
  {
    _id: '1',
    title: 'JavaScript Fundamentals',
    description: 'Test your knowledge of JavaScript basics',
    category: 'Programming',
    difficulty: 'easy',
    questions: [
      {
        _id: '1',
        question: 'What is the correct way to declare a variable in JavaScript?',
        type: 'multiple-choice',
        options: [
          { _id: '1', text: 'var myVar;', isCorrect: true },
          { _id: '2', text: 'variable myVar;', isCorrect: false },
          { _id: '3', text: 'v myVar;', isCorrect: false },
          { _id: '4', text: 'declare myVar;', isCorrect: false }
        ],
        points: 1,
        difficulty: 'easy'
      },
      {
        _id: '2',
        question: 'Which method is used to add an element to the end of an array?',
        type: 'multiple-choice',
        options: [
          { _id: '1', text: 'push()', isCorrect: true },
          { _id: '2', text: 'pop()', isCorrect: false },
          { _id: '3', text: 'shift()', isCorrect: false },
          { _id: '4', text: 'unshift()', isCorrect: false }
        ],
        points: 1,
        difficulty: 'easy'
      }
    ],
    timeLimit: 10,
    isTimeLimited: true,
    shuffleQuestions: true,
    shuffleOptions: true,
    passingScore: 60,
    maxAttempts: 3,
    isPublished: true,
    isActive: true,
    createdBy: {
      _id: '1',
      username: 'admin',
      firstName: 'Admin',
      lastName: 'User'
    },
    totalAttempts: 25,
    averageScore: 78,
    questionCount: 2,
    totalPoints: 2,
    createdAt: new Date('2024-01-15'),
    tags: ['javascript', 'programming', 'basics']
  },
  {
    _id: '2',
    title: 'React Components',
    description: 'Understanding React component lifecycle and hooks',
    category: 'Programming',
    difficulty: 'medium',
    questions: [
      {
        _id: '3',
        question: 'What hook is used for managing state in functional components?',
        type: 'multiple-choice',
        options: [
          { _id: '1', text: 'useState', isCorrect: true },
          { _id: '2', text: 'useEffect', isCorrect: false },
          { _id: '3', text: 'useContext', isCorrect: false },
          { _id: '4', text: 'useReducer', isCorrect: false }
        ],
        points: 1,
        difficulty: 'medium'
      }
    ],
    timeLimit: 15,
    isTimeLimited: true,
    shuffleQuestions: true,
    shuffleOptions: true,
    passingScore: 70,
    maxAttempts: 2,
    isPublished: true,
    isActive: true,
    createdBy: {
      _id: '1',
      username: 'admin',
      firstName: 'Admin',
      lastName: 'User'
    },
    totalAttempts: 15,
    averageScore: 82,
    questionCount: 1,
    totalPoints: 1,
    createdAt: new Date('2024-01-20'),
    tags: ['react', 'javascript', 'frontend']
  },
  {
    _id: '3',
    title: 'General Knowledge Quiz',
    description: 'Test your general knowledge across various topics',
    category: 'General Knowledge',
    difficulty: 'easy',
    questions: [
      {
        _id: '4',
        question: 'What is the capital of France?',
        type: 'multiple-choice',
        options: [
          { _id: '1', text: 'London', isCorrect: false },
          { _id: '2', text: 'Berlin', isCorrect: false },
          { _id: '3', text: 'Paris', isCorrect: true },
          { _id: '4', text: 'Madrid', isCorrect: false }
        ],
        points: 1,
        difficulty: 'easy'
      }
    ],
    timeLimit: 5,
    isTimeLimited: true,
    shuffleQuestions: false,
    shuffleOptions: true,
    passingScore: 50,
    maxAttempts: 5,
    isPublished: true,
    isActive: true,
    createdBy: {
      _id: '1',
      username: 'admin',
      firstName: 'Admin',
      lastName: 'User'
    },
    totalAttempts: 50,
    averageScore: 85,
    questionCount: 1,
    totalPoints: 1,
    createdAt: new Date('2024-01-10'),
    tags: ['general', 'knowledge', 'trivia']
  }
];

const mockResults = [
  {
    _id: '1',
    user: '2',
    quiz: '1',
    score: 80,
    percentage: 80,
    totalPoints: 2,
    earnedPoints: 1.6,
    totalQuestions: 2,
    correctAnswers: 1,
    timeSpent: 300,
    timeLimit: 10,
    isCompleted: true,
    isPassed: true,
    attemptNumber: 1,
    completedAt: new Date('2024-01-16'),
    answers: [
      {
        questionId: '1',
        selectedAnswer: '1',
        isCorrect: true,
        pointsEarned: 1
      },
      {
        questionId: '2',
        selectedAnswer: '2',
        isCorrect: false,
        pointsEarned: 0
      }
    ]
  }
];

const mockCategories = ['Programming', 'General Knowledge', 'Science', 'History', 'Mathematics'];

module.exports = {
  mockUsers,
  mockQuizzes,
  mockResults,
  mockCategories
};

