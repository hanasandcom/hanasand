// Run only in the opaque-origin preview frame. No application credentials or bridge.
import React from 'react'
import { createRoot } from 'react-dom/client'
import { transform } from 'sucrase'

const root = document.getElementById('app')
function showError(error) {
    root.textContent = 'Preview unavailable. ' + String(error?.message || error).slice(0, 240)
    root.style.cssText = 'padding:20px;font:14px/1.5 system-ui;overflow-wrap:anywhere'
}
window.addEventListener('error', event => showError(event.error || event.message))
try {
    const source = JSON.parse(document.getElementById('source').textContent)
    const { code } = transform(source, { transforms: ['jsx', 'typescript', 'imports'], jsxRuntime: 'classic' })
    const exports = {}
    const require = name => {
        if (name === 'react') return React
        throw new Error('This page needs ' + name + '. Use a self-contained React client page.')
    }
    // Use a classic script so the frame does not need unsafe-eval.
    window.previewRuntime = { React, require, exports, render() {
        if (!exports.default) throw new Error('Export a default page component.')
        createRoot(root, { onUncaughtError: showError }).render(React.createElement(exports.default))
    } }
    const script = document.createElement('script')
    script.textContent = [
        '(function(React, require, exports){',
        code,
        '})(window.previewRuntime.React, window.previewRuntime.require, window.previewRuntime.exports);',
        'window.previewRuntime.render()',
    ].join('\n')
    document.body.appendChild(script)
} catch (error) {
    showError(error)
}
