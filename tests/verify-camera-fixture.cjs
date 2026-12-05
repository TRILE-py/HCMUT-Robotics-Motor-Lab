// Rasterize the camera's rotated rectangle at pixel centers for the headless run.
function makeCameraCanvas(canvas = {}) {
  canvas.getContext = () => {
    const { width, height } = canvas;
    const data = new Uint8ClampedArray(width * height * 4);
    let position = [0, 0], angle = 0;
    return {
      save() {},
      restore() { position = [0, 0]; angle = 0; },
      translate(x, y) { position = [x, y]; },
      rotate(radians) { angle = radians; },
      fillRect(x, y, w, h) {
        if (this.fillStyle !== '#bfc5cb') return;
        const c = Math.cos(angle), s = Math.sin(angle);
        for (let row = 0; row < height; row++) {
          for (let col = 0; col < width; col++) {
            const dx = col + .5 - position[0], dy = row + .5 - position[1];
            const u = dx * c + dy * s, v = -dx * s + dy * c;
            if (u >= x && u < x + w && v >= y && v < y + h) {
              const offset = (row * width + col) * 4;
              data.fill(195, offset, offset + 3);
            }
          }
        }
      },
      getImageData() { return { data, width, height }; }
    };
  };
  return canvas;
}

module.exports = makeCameraCanvas;
