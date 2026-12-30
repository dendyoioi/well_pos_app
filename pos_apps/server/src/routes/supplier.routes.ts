import { Router } from 'express';
import {
  getSuppliers,
  getSupplierById,
  createSupplier,
  updateSupplier,
  deleteSupplier,
} from '../controllers/supplier.controller';
import { authenticate, requirePermission } from '../middlewares/auth.middleware';

export const supplierRouter = Router();

supplierRouter.use(authenticate);

supplierRouter.get('/', requirePermission('po_view'), getSuppliers);
supplierRouter.get('/:id', requirePermission('po_view'), getSupplierById);
supplierRouter.post('/', requirePermission('po_create'), createSupplier);
supplierRouter.put('/:id', requirePermission('po_create'), updateSupplier);
supplierRouter.delete('/:id', requirePermission('po_create'), deleteSupplier);
