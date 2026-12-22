const resolve = require('react-native-reanimated/jest/resolver');

// pnpm adds peer names to its folder names, which confuses the Reanimated resolver,
// so it only gets the part of the path that belongs to the package itself.
module.exports = (request, options) =>
  resolve(request, {
    ...options,
    basedir: options.basedir.split('node_modules').pop(),
    defaultResolver: (path, rest) =>
      options.defaultResolver(path, { ...rest, basedir: options.basedir }),
  });
