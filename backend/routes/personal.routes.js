const express = require('express');
const router = express.Router();

const cycleCtrl = require('../controllers/personal/cycle');
const expenseCtrl = require('../controllers/personal/expense');
const templateCtrl = require('../controllers/personal/template');

// Cycles & sections
router.post('/cycles', cycleCtrl.createCycle);
router.get('/cycles/current', cycleCtrl.getCurrentCycle);
router.get('/cycles', cycleCtrl.listCycles);
router.get('/cycles/:id', cycleCtrl.getCycleById);
router.patch('/cycles/:id/total', cycleCtrl.updateCycleTotal);
router.post('/cycles/:id/topup', cycleCtrl.addTopUp);
router.post('/cycles/:id/sections', cycleCtrl.addSection);
router.patch('/cycles/:id/sections/:sectionId', cycleCtrl.updateSection);
router.delete('/cycles/:id/sections/:sectionId', cycleCtrl.deleteSection);
router.post('/cycles/:id/transfer', cycleCtrl.transferBetweenSections);

// Personal expenses
router.post('/expenses', expenseCtrl.createExpense);
router.get('/expenses', expenseCtrl.listExpenses);
router.patch('/expenses/:id', expenseCtrl.updateExpense);
router.delete('/expenses/:id', expenseCtrl.deleteExpense);

// Template
router.get('/template', templateCtrl.getTemplate);
router.put('/template', templateCtrl.upsertTemplate);

module.exports = router;
