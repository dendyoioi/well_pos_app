import { Router } from 'express';
import { authenticate, authorize, requirePermission } from '../middlewares/auth.middleware';
import { Role } from '@prisma/client';
import {
  getPurchaseRequests,
  createPurchaseRequest,
  reviewPurchaseRequest,
  convertToPurchaseOrder,
  getApprovalFlowRules,
  saveApprovalFlowRules,
  getProcurementActionBadges,
  getRestockSuggestions,
  getSupplierInvoices,
  createSupplierInvoice,
  paySupplierInvoice,
  getOvertimeRequests,
  createOvertimeRequest,
  reviewOvertimeRequest,
  getLeaveRequests,
  createLeaveRequest,
  reviewLeaveRequest,
  getPayrollSlips,
  generatePayrollSlip,
  updatePayrollSlipStatus,
  getGlobalAuditLogs,
} from '../controllers/enterprise_core4.controller';

const router = Router();

// Seluruh endpoint Core Phase 4 Enterprise Support memerlukan autentikasi
router.use(authenticate);

// ============================================================================
// A. PROCUREMENT 6-STAGE
// ============================================================================

// 1. Daftar Purchase Request
router.get(
  '/procurement/requests',
  requirePermission('pr_view'),
  getPurchaseRequests
);

// 2. Buat Purchase Request Baru
router.post(
  '/procurement/requests',
  requirePermission('pr_create'),
  createPurchaseRequest
);

// 3. Review Approval / Rejection Purchase Request (Owner/Admin/Supervisor atau role berizin pr_approve)
router.post(
  '/procurement/requests/:id/review',
  requirePermission('pr_approve'),
  reviewPurchaseRequest
);

// 4. Konversi PR Approved menjadi Purchase Order resmi
router.post(
  '/procurement/requests/:id/convert-to-po',
  requirePermission('pr_convert_po'),
  convertToPurchaseOrder
);

// 4b. Konfigurasi Dynamic Approval Line untuk PR
router.get(
  '/procurement/approval-rules',
  requirePermission('pr_view'),
  getApprovalFlowRules
);
router.put(
  '/procurement/approval-rules',
  requirePermission('approval_line_manage'),
  saveApprovalFlowRules
);

// 4c. Action Queue Badges (Sidebar Persediaan) & Smart Restock Suggestions
router.get(
  '/procurement/action-badges',
  requirePermission('stock_view'),
  getProcurementActionBadges
);
router.get(
  '/procurement/restock-suggestions',
  requirePermission('pr_view'),
  getRestockSuggestions
);

// 5. Daftar Invoice / Tagihan Supplier (AP)
router.get(
  '/procurement/invoices',
  requirePermission('ap_view'),
  getSupplierInvoices
);

// 6. Buat Tagihan Supplier Baru (AP)
router.post(
  '/procurement/invoices',
  requirePermission('ap_create'),
  createSupplierInvoice
);

// 7. Pembayaran Tagihan Supplier (Owner/Admin atau role berizin ap_pay)
router.post(
  '/procurement/invoices/:id/payments',
  requirePermission('ap_pay'),
  paySupplierInvoice
);

// ============================================================================
// B. WORKFORCE ENTERPRISE — OVERTIME, LEAVE, & PAYROLL REKAP
// ============================================================================

// 8. Daftar Pengajuan Lembur
router.get(
  '/workforce/overtimes',
  getOvertimeRequests
);

// 9. Buat Pengajuan Lembur
router.post(
  '/workforce/overtimes',
  createOvertimeRequest
);

// 10. Review Persetujuan Lembur
router.post(
  '/workforce/overtimes/:id/review',
  authorize(Role.OWNER, Role.ADMIN, Role.SUPERVISOR),
  reviewOvertimeRequest
);

// 11. Daftar Pengajuan Cuti / Izin
router.get(
  '/workforce/leaves',
  getLeaveRequests
);

// 12. Buat Pengajuan Cuti / Izin
router.post(
  '/workforce/leaves',
  createLeaveRequest
);

// 13. Review Persetujuan Cuti / Izin
router.post(
  '/workforce/leaves/:id/review',
  authorize(Role.OWNER, Role.ADMIN, Role.SUPERVISOR),
  reviewLeaveRequest
);

// 14. Daftar Slip Gaji / Rekap Payroll
router.get(
  '/workforce/payroll',
  authorize(Role.OWNER, Role.ADMIN, Role.SUPERVISOR),
  getPayrollSlips
);

// 15. Generate / Upsert Slip Gaji (Khusus OWNER / ADMIN)
router.post(
  '/workforce/payroll/generate',
  authorize(Role.OWNER, Role.ADMIN),
  generatePayrollSlip
);

// 16. Update Status Slip Gaji (FINALIZED / PAID)
router.post(
  '/workforce/payroll/:id/status',
  authorize(Role.OWNER, Role.ADMIN),
  updatePayrollSlipStatus
);

// ============================================================================
// C. GLOBAL AUDIT TRAIL
// ============================================================================

// 17. Daftar Audit Log Sistem
router.get(
  '/audit-logs',
  authorize(Role.OWNER, Role.ADMIN, Role.SUPERVISOR),
  getGlobalAuditLogs
);

export default router;
