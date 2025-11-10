/** Backend Jest config (Node) */
module.exports = {
  testEnvironment: 'node',
  testMatch: ['**/tests/**/*.test.js'],
  setupFilesAfterEnv: ['<rootDir>/tests/setupTests.js'],

  // Coverage
  collectCoverage: true,
  collectCoverageFrom: [
    'server.js',
    'app.js',
    'db.js',
    'routes/**/*.js',
    'services/**/*.js',
    'repos/**/*.js',
    '!tests/**',
    '!node_modules/**',
    '!coverage/**',
    '!jest.config.js'
  ],
  coverageDirectory: 'coverage',
  coverageReporters: ['text', 'lcov', 'cobertura'],
  // Opcional: umbrales mínimos (ajusta valores si querés exigir gate local)
  // coverageThreshold: { global: { lines: 70, statements: 70, branches: 60, functions: 70 } },

  // Reporte JUnit para el pipeline (PublishTestResults@2)
  reporters: [
    'default',
    ['jest-junit', {
      outputDirectory: 'reports/junit',
      outputName: 'backend-junit.xml',
      ancestorSeparator: ' > ',
      usePathForSuiteName: true
    }]
  ],

  clearMocks: true,
  restoreMocks: true,
  verbose: true,
  testTimeout: 10000,
  testPathIgnorePatterns: ['/node_modules/', '/dist/', '/coverage/']
};
