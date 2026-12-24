// dashboard/truth — public presentational Truth board surface.
export { TruthBoard, TRUTH_CATEGORIES, type TruthCategory } from './TruthBoard';
export { TruthDashboard, type TruthDashboardProps } from './TruthDashboard';
export { TruthSettingsDialog, type TruthSettingsDialogProps, type TruthSettingsModel } from './TruthSettingsDialog';
export { TruthResultDialog, type TruthResultDialogProps } from './TruthResultDialog';
export { buildTruthCatalog, type TruthTaskInput } from './catalog';
export {
    createTruthAudit,
    serializeTruthAudit,
    toTruthAuditValue,
    TRUTH_AUDIT_SCHEMA_VERSION,
    type TruthAuditDocument,
    type TruthAuditInput,
} from './audit';
export { formatElapsedMs } from './format';
export {
    TRUTH_CATEGORY_SIZE,
    TRUTH_SUITE_TOTAL,
    type TruthBoardProps,
    type TruthCatalog,
    type TruthCellState,
    type TruthCategoryView,
    type TruthModelView,
    type TruthResultSelection,
    type TruthResultState,
    type TruthRunStatus,
    type TruthTaskView
} from './types';
