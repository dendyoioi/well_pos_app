import { Router } from 'express';
import {
  getPurchaseOrders,
  getPurchaseOrderById,
  createPurchaseOrder,
  issuePurchaseOrder,
  receivePurchaseOrder,
  cancelPurchaseOrder,
} from '../controllers/purchase_order.controller';
import { authenticate, requirePermission } from '../middlewares/auth.middleware';

export const purchaseOrderRouter = Router();

// Modul Purchase Order & Pengadaan Barang Supplier (diatur via RBAC granular Manajemen Staf)
purchaseOrderRouter.use(authenticate);

purchaseOrderRouter.get('/', requirePermission('po_view'), getPurchaseOrders);
purchaseOrderRouter.get('/:id', requirePermission('po_view'), getPurchaseOrderById);
purchaseOrderRouter.post('/', requirePermission('po_create'), createPurchaseOrder);
purchaseOrderRouter.post('/:id/issue', requirePermission('po_create'), issuePurchaseOrder);
purchaseOrderRouter.post('/:id/receive', requirePermission('po_receive'), receivePurchaseOrder);
purchaseOrderRouter.post('/:id/cancel', requirePermission('po_cancel'), cancelPurchaseOrder);
