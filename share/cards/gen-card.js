const fs = require('fs');
const { renderCardSVG } = require('../renderer/card-renderer.js');
const data = JSON.parse(fs.readFileSync(__dirname + '/fixture-challenge.json', 'utf8'));
const svg = renderCardSVG(data);
fs.writeFileSync(__dirname + '/test-output.svg', svg);
console.log('Written', __dirname + '/test-output.svg, length:', svg.length);
