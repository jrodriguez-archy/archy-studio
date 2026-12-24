// What the placer says about where Archy went (decision.why from result-web), turned into what Claude
// should do next. A reason it can fix with another reading of the same photo is told apart from one that
// needs another photo, so Claude never spends tries on readings when the photo itself is the problem.

export type Why = { code: string; text?: string };
export type Decision = {
  kind?: string; float?: boolean; pitch?: number; h?: number; yaw?: number; dist_m?: number;
  why?: { surface?: Why | null; target?: Why | null; target_distance?: number; hands_behind?: boolean };
};

// The photo itself: the camera too close, too flat or too far, or the free surface far from the people.
const NEW_PHOTO = new Set(['too_close', 'edge_on', 'size', 'too_far', 'floor', 'behind_people']);

export function placeNote(d?: Decision): string | null {
  if (!d) return null;
  const where = d.kind ?? 'near the people';
  if (d.float) {
    const s = d.why?.surface;
    if (!s) {
      // A service without why: read it from the camera's pitch.
      const pitch = Math.abs(d.pitch ?? 0);
      return pitch < 8
        ? `Archy floats here (${where}): the camera looks down only ${pitch.toFixed(0)}° and sees the surface almost edge on (he needs about 8° or more to stand on it). If they asked for him on a surface, make a new photo with archybot_plate where the camera looks down onto it (a desk or table at hip height, seen from standing eye level), not another reading of this one.`
        : `Archy floats here (${where}): the surface is seen well (${pitch.toFixed(0)}° from above), but no free spot on it kept the rules (clear of hands and objects, at least 1.1 m from the camera, close to the people). If they asked for him on the surface, read it again with a target on a clearly empty part of it, near the people and away from their hands; if there is none, make a photo with more free surface between them.`;
    }
    const said = s.text ? ` (${s.text})` : '';
    const valid = 'A floating Archy is a good result; change it only if they asked for him on a surface.';
    return NEW_PHOTO.has(s.code)
      ? `Archy floats here (${where}): there was no surface for him because of the photo itself, ${s.code}${said}. ${valid} If they did, another reading will not help: make a new photo with archybot_plate (a desk or table at hip height with free space near the people; Studio already asks for the camera a few steps back, looking down onto it).`
      : `Archy floats here (${where}): no spot on the surface kept the rules, ${s.code}${said}. ${valid} If they did, read the photo again with the target on a clearly empty part of the surface, near the people and away from hands and objects; if your reading was already right, the photo has no free spot: make one with more free surface between the people.`;
  }
  const t = d.why?.target;
  if (t && (d.why?.target_distance ?? 0) > 0.08) return `Archy stands on the surface, a little away from your target: ${t.text ?? t.code}.`;
  return null;
}

// No place at all (status regenerate). The placer still says which rule ruled the surface out.
export function rejectNote(d?: Decision): string {
  const s = d?.why?.surface;
  const said = s ? `: ${s.code}${s.text ? ` (${s.text})` : ''}` : '';
  const head = `There is no place for Archy in this photo that keeps the rules${said}.`;
  if (s && !NEW_PHOTO.has(s.code)) return `${head} Look at your reading first: if a keepout, hands or person box covers the free part of the surface, or the target is not on a clearly empty spot, place him again with a tighter reading (archybot_place, same job). If the reading was right, the photo has no free spot: make another photo with archybot_plate with a clear stretch of surface between two people and nothing on it. At most 2 more tries; then propose another scene.`;
  return `${head} Another reading will not help: make another photo with archybot_plate (a desk or table at hip height, a clear stretch of it between two people; Studio already asks for the camera a few steps back, looking down onto it). At most 2 more tries; then propose another scene.`;
}
