// Alpha bounds measured on the registered 960px sprites. Both bonnet states share these bounds.
export const bodyBounds = [[44,916],[36,924],[28,932],[34,926],[6,954],[6,954],[6,954]];
export const conveyor = { width:1000, height:400, left:240, right:770, beltY:315,
  spriteWidth:252, spriteScale:1.29, gap:235, spawnMargin:24 };
export const crossing = conveyor.right - conveyor.left;

export function bodyEdges(id) {
  const [front, rear] = bodyBounds[id - 1];
  const scale = conveyor.spriteWidth * conveyor.spriteScale;
  return { front:(front / 960 - .5) * scale, rear:(rear / 960 - .5) * scale };
}

export function spacing(leadingId, followingId) {
  return bodyEdges(leadingId).rear + conveyor.gap - bodyEdges(followingId).front;
}
