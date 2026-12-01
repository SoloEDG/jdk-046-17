export const FIELD_WIDTH = 670;
export const FIELD_HEIGHT = 440;

export const stars = Array.from({ length: 330 }, (_, index) => {
  const noise = (seed: number) => {
    const value = Math.sin((index + 1) * seed) * 43758.5453;
    return value - Math.floor(value);
  };
  return {
    x: noise(12.9898) * FIELD_WIDTH,
    y: noise(78.233) * FIELD_HEIGHT,
    size: noise(33.17) < .07 ? 2 : 1,
    alpha: .14 + noise(16.43) * .51,
  };
});
