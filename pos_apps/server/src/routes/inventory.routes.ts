import { Router } from 'express';
import {
  recordStockIn,
  recordStockOut,
  recordStockAdjustment,
  recordBulkStockAdjustment,
  recordBulkStockIn,
  recordBulkStockOut,
  recordBulkTransfer,
  transferStock,
  getStockMovements,
  getLowStockProducts,
  getExpiryAlerts,
} from '../controllers/inventory.controller';
import { authenticate, requirePermission } from '../middlewares/auth.middleware';

export const inventoryRouter = Router();

// Semua operasi stok memerlukan autentikasi user
inventoryRouter.use(authenticate);

// Read-only pemantauan stok (Kasir & Barista bisa memeriksa stok tipis & mutasi dasar)
inventoryRouter.get('/movements', getStockMovements);
inventoryRouter.get('/low-stock', getLowStockProducts);
inventoryRouter.get('/expiry-alerts', getExpiryAlerts);

// Operasi Penyesuaian, Opname, Transfer, dan Barang Masuk (RBAC granular Manajemen Staf)
inventoryRouter.post('/stock-in', requirePermission('stock_in'), recordStockIn);
inventoryRouter.post('/bulk-stock-in', requirePermission('stock_in'), recordBulkStockIn);
inventoryRouter.post('/stock-out', requirePermission('stock_adjustment'), recordStockOut);
inventoryRouter.post('/bulk-stock-out', requirePermission('stock_adjustment'), recordBulkStockOut);
inventoryRouter.post('/adjustment', requirePermission('stock_adjustment'), recordStockAdjustment);
inventoryRouter.post('/bulk-adjustment', requirePermission('stock_adjustment'), recordBulkStockAdjustment);
inventoryRouter.post('/transfer', requirePermission('stock_transfer'), transferStock);
inventoryRouter.post('/bulk-transfer', requirePermission('stock_transfer'), recordBulkTransfer);


