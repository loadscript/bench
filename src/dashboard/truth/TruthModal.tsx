// dashboard/truth/TruthModal.tsx — accessible shared dialog chrome.
import React from 'react';
import { styledComponent } from '@presource/react';

const Backdrop = styledComponent('div', {
    position: 'fixed',
    inset: 0,
    zIndex: 1000,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
    boxSizing: 'border-box',
    minWidth: 0,
    overflowX: 'hidden',
    background: 'rgba(3, 7, 10, 0.78)'
});

const Panel = styledComponent('div', {
    display: 'flex',
    flexDirection: 'column',
    gap: 18,
    width: '100%',
    maxWidth: 760,
    minWidth: 0,
    flexShrink: 1,
    maxHeight: '90vh',
    overflowY: 'auto',
    overflowX: 'hidden',
    boxSizing: 'border-box',
    padding: 22,
    border: '1px solid #35434b',
    borderRadius: 14,
    background: '#10171c',
    color: '#eef5f6',
    boxShadow: '0 24px 80px rgba(0, 0, 0, 0.45)',
    fontFamily: "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
});

const Header = styledComponent('div', {
    display: 'flex',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 16,
    minWidth: 0
});

const Title = styledComponent('h2', {
    margin: 0,
    color: '#f5f9fa',
    fontSize: 18,
    lineHeight: 1.25,
    letterSpacing: '-0.02em',
    minWidth: 0,
    overflowWrap: 'anywhere'
});

const CloseButton = styledComponent('button', {
    appearance: 'none',
    flexShrink: 0,
    width: 30,
    height: 30,
    padding: 0,
    border: '1px solid #3a4850',
    borderRadius: 7,
    background: '#162127',
    color: '#c8d5da',
    fontSize: 20,
    lineHeight: 1,
    cursor: 'pointer'
});

type ModalPanel = React.ForwardRefExoticComponent<
    React.HTMLAttributes<HTMLDivElement> & React.RefAttributes<HTMLDivElement>
>;
const ModalPanel = Panel as unknown as ModalPanel;
type ModalCloseButton = React.ForwardRefExoticComponent<
    React.ButtonHTMLAttributes<HTMLButtonElement> & React.RefAttributes<HTMLButtonElement>
>;
const ModalCloseButton = CloseButton as unknown as ModalCloseButton;

export interface TruthModalProps {
    title: string;
    titleId: string;
    onClose: () => void;
    children: React.ReactNode;
    testId?: string;
}

/** Escape, backdrop, close-button, focus restoration, and a simple focus trap. */
export function TruthModal({ title, titleId, onClose, children, testId }: TruthModalProps) {
    const panelRef = React.useRef<HTMLDivElement>(null);
    const closeButtonRef = React.useRef<HTMLButtonElement>(null);
    const closeCallbackRef = React.useRef(onClose);
    closeCallbackRef.current = onClose;

    React.useEffect(() => {
        const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        closeButtonRef.current?.focus();
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                event.preventDefault();
                closeCallbackRef.current();
                return;
            }
            if (event.key !== 'Tab') return;
            const panel = panelRef.current;
            if (!panel) return;
            const focusable = Array.from(
                panel.querySelectorAll<HTMLElement>(
                    'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [href], [tabindex]:not([tabindex="-1"])'
                )
            );
            if (focusable.length === 0) return;
            const first = focusable[0];
            const last = focusable[focusable.length - 1];
            if (event.shiftKey && document.activeElement === first) {
                event.preventDefault();
                last.focus();
            } else if (!event.shiftKey && document.activeElement === last) {
                event.preventDefault();
                first.focus();
            }
        };
        document.addEventListener('keydown', handleKeyDown);
        return () => {
            document.removeEventListener('keydown', handleKeyDown);
            previousFocus?.focus();
        };
    }, []);

    return (
        <Backdrop
            data-testid={testId}
            onMouseDown={(event) => {
                if (event.target === event.currentTarget) closeCallbackRef.current();
            }}
        >
            <ModalPanel
                ref={panelRef}
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
            >
                <Header>
                    <Title id={titleId}>{title}</Title>
                    <ModalCloseButton
                        ref={closeButtonRef}
                        type="button"
                        aria-label="Close dialog"
                        onClick={() => closeCallbackRef.current()}
                    >
                        ×
                    </ModalCloseButton>
                </Header>
                {children}
            </ModalPanel>
        </Backdrop>
    );
}
