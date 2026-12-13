import { Router } from 'express';
import { requireAuth } from '../auth.js';
import { getSpace } from '../services/access.js';
import { overallBalances } from '../services/balances.js';
import {
  currentMonthKey,
  groupSummary,
  listActivity,
  listExpenses,
  listMembers,
  monthTotals,
  previousMonthKey,
} from '../services/queries.js';

export const overviewRouter = Router();
overviewRouter.use(requireAuth);

overviewRouter.get('/', (req, res) => {
  const userId = req.user!.id;
  const space = getSpace();
  const month = currentMonthKey();

  res.json({
    members: listMembers(),
    space: groupSummary(space.id, userId),
    overall: overallBalances(userId),
    recentExpenses: listExpenses(userId, { limit: 8 }).expenses,
    recentActivity: listActivity(userId, 8),
    month: {
      current: monthTotals(userId, month),
      previous: monthTotals(userId, previousMonthKey()),
    },
  });
});
