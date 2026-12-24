// dashboard — dashboard feature public surface
export * from './BenchDashboard';
export * from './context';
export * from './components';
export * from './utilities';
export * from './sample';
export * from './framework';
export * from './plugins';
export * from './scenarios';
// Truth board exports use explicit aliases so the suite's TruthCategory and
// TRUTH_CATEGORIES metadata names remain unambiguous at the package root.
export {
    TruthBoard,
    TRUTH_CATEGORIES as TRUTH_BOARD_CATEGORIES,
    type TruthCategory as TruthBoardCategory
} from './truth/TruthBoard';
export { TruthDashboard, type TruthDashboardProps } from './truth/TruthDashboard';
export {
    TruthSettingsDialog,
    type TruthSettingsDialogProps,
    type TruthSettingsModel
} from './truth/TruthSettingsDialog';
export { TruthResultDialog, type TruthResultDialogProps } from './truth/TruthResultDialog';
export {
    TRUTH_CATEGORY_SIZE,
    TRUTH_SUITE_TOTAL,
    type TruthBoardProps,
    type TruthCellState,
    type TruthModelView,
    type TruthResultSelection,
    type TruthResultState,
    type TruthRunStatus,
    type TruthTaskView
} from './truth/types';
