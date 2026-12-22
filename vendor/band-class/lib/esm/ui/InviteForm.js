import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/** Band Class — invite someone by their username. */
import { useState } from 'react';
import { UserPlus } from 'lucide-react';
import { INPUT, PILL } from './Plain';
export function InviteForm({ onInvite, label = 'Invite' }) {
    const [name, setName] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(null);
    return (_jsxs("form", { className: "space-y-1.5", onSubmit: async (e) => {
            e.preventDefault();
            setBusy(true);
            setError(null);
            try {
                await onInvite(name.trim());
                setName('');
            }
            catch (err) {
                setError(err.message);
            }
            setBusy(false);
        }, children: [_jsxs("div", { className: "flex gap-2", children: [_jsx("input", { className: INPUT, value: name, onChange: (e) => setName(e.target.value), placeholder: "Their username", "aria-label": "Their username", autoCapitalize: "none", autoComplete: "off", spellCheck: false }), _jsxs("button", { type: "submit", disabled: busy || !name.trim(), className: `${PILL} shrink-0`, children: [_jsx(UserPlus, { size: 14 }), " ", label] })] }), error && (_jsx("p", { role: "alert", className: "text-xs text-red-300", children: error }))] }));
}
