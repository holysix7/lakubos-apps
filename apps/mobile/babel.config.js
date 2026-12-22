const icons = require("@lakubos/design/icon-names.json");

module.exports = (api) => {
  api.cache(true);
  return {
    presets: ["babel-preset-expo"],
    // Ikon ditanam ke dalam app, jadi tetap muncul tanpa internet.
    // Setelah mengubah icon-names.json, restart Metro pakai: pnpm start --clear
    plugins: [["react-native-iconify/babel", { icons: Object.values(icons) }]],
  };
};
