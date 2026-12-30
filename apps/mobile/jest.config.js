module.exports = {
  preset: 'jest-expo/android',
  resolver: '<rootDir>/jest.resolver.js',
  setupFiles: ['react-native-gesture-handler/jestSetup', '<rootDir>/jest.setup.js'],
  testMatch: ['<rootDir>/screen-tests/**/*.test.tsx'],
  testTimeout: 20000,
};
