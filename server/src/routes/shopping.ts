import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../auth.js';
import { parseBody } from '../lib/validate.js';
import { requireSpaceMember } from '../services/access.js';
import {
  addItem,
  bulkAdd,
  bulkDelete,
  bulkUpdate,
  clearChecked,
  deleteItem,
  getItem,
  listItems,
  suggestions,
  updateItem,
  type ShoppingUser,
} from '../services/shopping.js';

export const shoppingRouter = Router();
shoppingRouter.use(requireAuth);

// Categories are free-form text: the built-in ones are known to the client, but
// a group can also invent its own (e.g. "Animali"). We only bound the length.
const categorySchema = z.string().trim().min(1).max(40);

const createSchema = z.object({
  // Accettato per compatibilità con i client esistenti, ma non più necessario.
  groupId: z.number().int().positive().optional(),
  name: z.string().trim().min(1, 'Scrivi un prodotto').max(120),
  quantity: z.string().trim().max(30).default(''),
  category: categorySchema.default('other'),
  assignedTo: z.number().int().positive().nullable().optional(),
  needed: z.boolean().optional().default(true),
});

const bulkSchema = z.object({
  // Accettato per compatibilità con i client esistenti, ma non più necessario.
  groupId: z.number().int().positive().optional(),
  // Used by the client to restore items on undo without spamming the feed.
  silent: z.boolean().optional(),
  items: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(120),
        quantity: z.string().trim().max(30).default(''),
        category: categorySchema.default('other'),
        assignedTo: z.number().int().positive().nullable().optional(),
        checked: z.boolean().optional(),
        needed: z.boolean().optional(),
      }),
    )
    .min(1)
    .max(500),
});

const bulkUpdateSchema = z.object({
  // Accettato per compatibilità con i client esistenti, ma non più necessario.
  groupId: z.number().int().positive().optional(),
  ids: z.array(z.number().int().positive()).min(1).max(500),
  assignedTo: z.number().int().positive().nullable().optional(),
  checked: z.boolean().optional(),
  needed: z.boolean().optional(),
});

const bulkDeleteSchema = z.object({
  // Accettato per compatibilità con i client esistenti, ma non più necessario.
  groupId: z.number().int().positive().optional(),
  ids: z.array(z.number().int().positive()).min(1).max(500),
});

const clearSchema = z.object({
  // Accettato per compatibilità con i client esistenti, ma non più necessario.
  groupId: z.number().int().positive().optional(),
});

const updateSchema = z.object({
  name: z.string().trim().min(1, 'Scrivi un prodotto').max(120).optional(),
  quantity: z.string().trim().max(30).optional(),
  category: categorySchema.optional(),
  checked: z.boolean().optional(),
  needed: z.boolean().optional(),
  assignedTo: z.number().int().positive().nullable().optional(),
});

function actor(req: { user?: { id: number; name: string } }): ShoppingUser {
  return { id: req.user!.id, name: req.user!.name };
}

shoppingRouter.get('/', (req, res) => {
  const space = requireSpaceMember(req.user!.id);
  res.json({ items: listItems(space.id) });
});

shoppingRouter.get('/suggestions', (req, res) => {
  const space = requireSpaceMember(req.user!.id);
  res.json({ suggestions: suggestions(space.id) });
});

shoppingRouter.post('/', (req, res) => {
  const data = parseBody(createSchema, req.body);
  const space = requireSpaceMember(req.user!.id);
  res.status(201).json(addItem(space, actor(req), data));
});

shoppingRouter.post('/bulk', (req, res) => {
  const data = parseBody(bulkSchema, req.body);
  const space = requireSpaceMember(req.user!.id);
  const added = bulkAdd(space, actor(req), data.items, Boolean(data.silent));
  res.status(201).json({ added });
});

shoppingRouter.post('/bulk-update', (req, res) => {
  const data = parseBody(bulkUpdateSchema, req.body);
  const space = requireSpaceMember(req.user!.id);
  bulkUpdate(space, actor(req), data);
  res.json({ ok: true });
});

shoppingRouter.post('/bulk-delete', (req, res) => {
  const data = parseBody(bulkDeleteSchema, req.body);
  const space = requireSpaceMember(req.user!.id);
  res.json({ deleted: bulkDelete(space, actor(req), data.ids) });
});

shoppingRouter.post('/clear-checked', (req, res) => {
  parseBody(clearSchema, req.body);
  const space = requireSpaceMember(req.user!.id);
  res.json(clearChecked(space, actor(req)));
});

shoppingRouter.patch('/:id', (req, res) => {
  const existing = getItem(Number(req.params.id));
  requireSpaceMember(req.user!.id);
  const data = parseBody(updateSchema, req.body);
  res.json({ item: updateItem(existing, actor(req), data) });
});

shoppingRouter.delete('/:id', (req, res) => {
  const existing = getItem(Number(req.params.id));
  requireSpaceMember(req.user!.id);
  deleteItem(existing, actor(req));
  res.json({ ok: true });
});
