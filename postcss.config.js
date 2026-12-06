import autoprefixer from "autoprefixer";
import customProperties from "postcss-custom-properties";

// Static fallbacks for CSS variables (supported from iOS 9.3) and -webkit- prefixes.
export default {
  plugins: [customProperties({ preserve: true }), autoprefixer()],
};
