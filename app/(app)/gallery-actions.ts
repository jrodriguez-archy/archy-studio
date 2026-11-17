'use server';

import { loadPieces, type Piece, type PieceFilter } from '@/lib/gallery';
import { currentUser } from '@/lib/team';

const ID = /^[0-9a-f-]{36}$/i;
const clean = (f: PieceFilter): PieceFilter => ({
  userId: f.userId && ID.test(f.userId) ? f.userId : undefined,
  projectId: f.projectId && ID.test(f.projectId) ? f.projectId : undefined,
  archived: !!f.archived,
  sharedOnly: !!f.sharedOnly,
  made: f.made === 'template' || f.made === 'exploration' ? f.made : undefined,
});

// The next page of the gallery: designs older than `before`.
export async function morePiecesAction(filter: PieceFilter, before: string): Promise<Piece[]> {
  const me = await currentUser();
  if (!me) return [];
  return loadPieces({ ...clean(filter), viewerId: me.id, before });
}

// One set as it is now, for a live update (empty when it no longer belongs to this view).
export async function setPiecesAction(filter: PieceFilter, setId: string): Promise<Piece[]> {
  const me = await currentUser();
  if (!me || !ID.test(setId)) return [];
  return loadPieces({ ...clean(filter), viewerId: me.id, setId }, 50);
}
