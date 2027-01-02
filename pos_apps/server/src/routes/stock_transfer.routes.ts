import { Router } from 'express';
import {
  getTransfers,
  getTransferById,
  createTransfer,
  dispatchTransfer,
  receiveTransfer,
  cancelTransfer,
} from '../controllers/stock_transfer.controller';
import { authenticate, requirePermission } from '../middlewares/auth.middleware';

export const stockTransferRouter = Router();

// Modul Mutasi & Transfer Stok Antar Toko (RBAC granular Manajemen Staf)
stockTransferRouter.use(authenticate);

stockTransferRouter.get('/', requirePermission('stock_view'), getTransfers);
stockTransferRouter.get('/:id', requirePermission('stock_view'), getTransferById);
stockTransferRouter.post('/', requirePermission('stock_transfer'), createTransfer);
stockTransferRouter.post('/:id/dispatch', requirePermission('stock_transfer'), dispatchTransfer);
stockTransferRouter.post('/:id/receive', requirePermission('stock_transfer'), receiveTransfer);
stockTransferRouter.post('/:id/cancel', requirePermission('stock_transfer'), cancelTransfer);
