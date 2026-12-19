export default function VmSetupFeedback({ os, suggestion, packages }: { os: string, suggestion: string, packages: string[] }) {
    const usesApt = os.startsWith('ubuntu-') || os.startsWith('debian-') || os === 'kali'
    return <>
        {!suggestion && usesApt &&
            <p className='text-xs text-ui-muted'>You can also request packages outside the list, for example “install packages jq, ripgrep”.</p>}
        {suggestion && <p role='status' className='text-sm text-ui-muted'>{suggestion}</p>}
        {packages.length > 0 && <p className='text-xs text-ui-muted'>Additional packages: {packages.join(', ')}</p>}
    </>
}
