// Alpha bounds measured on the registered 960px sprites. Both bonnet states share these bounds.
export const bodyBounds = { 1:[44,916], 2:[36,924], 4:[34,926], 5:[6,954], 7:[6,954], 8:[6,954], 9:[22,938], 10:[26,934], 11:[40,920], 12:[14,946] };
export const conveyor = { width:1000, height:400, left:240, right:770, beltY:315,
  spriteWidth:252, spriteScale:1.29, gap:235, spawnMargin:24 };
export const tractorGroundY = conveyor.beltY + 11;
export const crossing = conveyor.right - conveyor.left;

export function bodyEdges(id) {
  const [front, rear] = bodyBounds[id];
  const scale = conveyor.spriteWidth * conveyor.spriteScale;
  return { front:(front / 960 - .5) * scale, rear:(rear / 960 - .5) * scale };
}

export function spacing(leadingId, followingId) {
  return bodyEdges(leadingId).rear + conveyor.gap - bodyEdges(followingId).front;
}
