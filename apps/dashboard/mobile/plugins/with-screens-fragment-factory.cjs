const { withMainActivity } = require('expo/config-plugins');

// A restored activity must not restore fragments whose React views no longer exist.
module.exports = config => withMainActivity(config, config => {
  const activity = config.modResults;
  const line = 'supportFragmentManager.fragmentFactory = com.swmansion.rnscreens.fragment.restoration.RNScreensFragmentFactory()';
  if (!activity.contents.includes(line)) {
    const onCreate = /^([ \t]*)(super\.onCreate\(\w+\))/m;
    if (activity.language !== 'kt' || !onCreate.test(activity.contents)) {
      throw new Error('Could not find Kotlin MainActivity onCreate for native screens.');
    }
    activity.contents = activity.contents.replace(onCreate, (_, indent, call) => indent + line + '\n' + indent + call);
  }
  return config;
});
