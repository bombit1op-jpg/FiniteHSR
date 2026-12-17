const isProd = process.env.NODE_ENV === 'production'

/** PostCSS pipeline: modern CSS for dev, prefixed and minified CSS for production. */
module.exports = {
  plugins: [
    require('postcss-preset-env')({
      stage: 2,
      features: {
        'custom-properties': false,
        'nesting-rules': false,
      },
    }),
    require('autoprefixer')(),
    ...(isProd ? [require('cssnano')()] : []),
  ],
}
