/** Types + pure mappers only. No Prisma import. Client code uses `import type`. */
export interface CommentDto {
  id: string;
  taskId: string;
  body: string;
  author: { id: string; name: string };
  createdAt: string; // ISO 8601
}

export interface CommentRow {
  id: string;
  taskId: string;
  body: string;
  createdAt: Date;
  author: { id: string; name: string };
}

export const toCommentDto = (c: CommentRow): CommentDto => ({
  id: c.id,
  taskId: c.taskId,
  body: c.body,
  author: { id: c.author.id, name: c.author.name },
  createdAt: c.createdAt.toISOString(),
});
