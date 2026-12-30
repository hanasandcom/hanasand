'use client'

import { useQuickLookup } from './QuickLookup'
import { Globe2, ArrowRight, SlidersHorizontal, Plus } from 'lucide-react'
import type { Dispatch, SetStateAction } from 'react'
import type { BrowserRunHistory, BrowserRunStats, SandboxCapacity, SandboxProfile } from '../types'
import { browserFingerprints } from '../browserSetup'
import { isDefaultProfile, profileSyncLabel } from '../browserProfiles'
import {EvidenceSearch} from './EvidenceSearch'
import BrowserHistory from '../BrowserHistory'
import { HistoryPanel } from './RunHistoryPanel'
import { ProfilePicker, ProfileToolEditor } from './ProfileControls'
import { BrowserMetadataField } from './BrowserMetadataField'

type BrowserLandingProps = {
    formReady: boolean; target: string; setTarget: Dispatch<SetStateAction<string>>; normalizedTarget: string; startRun: (triage?: boolean) => void
    capacity: SandboxCapacity | null; runStats: BrowserRunStats | null; customUserAgent: string; customViewportWidth: string; customViewportHeight: string; streamResolution: { width: number; height: number }
    customLocale: string; customTimezoneId: string; customPlatform: string; activeUserAgentLabel: string
    setCustomUserAgent: Dispatch<SetStateAction<string>>; setCustomViewportWidth: Dispatch<SetStateAction<string>>; setCustomViewportHeight: Dispatch<SetStateAction<string>>
    setCustomLocale: Dispatch<SetStateAction<string>>; setCustomTimezoneId: Dispatch<SetStateAction<string>>; setCustomPlatform: Dispatch<SetStateAction<string>>
    applyFingerprint: (id: string) => void; paidBrowserPlan: boolean; profiles: SandboxProfile[]; selectedProfile: SandboxProfile; setSelectedProfileId: Dispatch<SetStateAction<string>>
    deleteProfile: (id: string) => void; profileSyncState: 'local' | 'loading' | 'synced' | 'saving' | 'error'; customProfileName: string; setCustomProfileName: Dispatch<SetStateAction<string>>; saveProfile: () => void
    customToolName: string; customToolUrl: string; setCustomToolName: Dispatch<SetStateAction<string>>; setCustomToolUrl: Dispatch<SetStateAction<string>>
    addToolToSelectedProfile: () => void; removeToolFromSelectedProfile: (id: string) => void; history: BrowserRunHistory[]; quotaStatus: 'loading' | 'ready' | 'unavailable'
    historyReady: boolean; deleteHistory: (ids?: string[]) => Promise<void>; retryHistory: () => Promise<void>; shareFinding: (run: BrowserRunHistory) => Promise<string>; resultClientId: string
}

export function BrowserLanding(props: BrowserLandingProps) {
    const { formReady, target, setTarget, normalizedTarget, startRun, capacity, runStats, customUserAgent, customViewportWidth, customViewportHeight, streamResolution, customLocale, customTimezoneId, customPlatform, activeUserAgentLabel, setCustomUserAgent, setCustomViewportWidth, setCustomViewportHeight, setCustomLocale, setCustomTimezoneId, setCustomPlatform, applyFingerprint, paidBrowserPlan, profiles, selectedProfile, setSelectedProfileId, deleteProfile, profileSyncState, customProfileName, setCustomProfileName, saveProfile, customToolName, customToolUrl, setCustomToolName, setCustomToolUrl, addToolToSelectedProfile, removeToolFromSelectedProfile, history, quotaStatus, historyReady, deleteHistory, retryHistory, shareFinding, resultClientId } = props
    const lookup = useQuickLookup(target, () => startRun(true))
    return (
        <main data-browser-landing className='flex h-full min-h-0 flex-col overflow-y-auto bg-ui-canvas px-4 py-3 text-ui-text sm:px-6'>
            <section className='mx-auto my-auto w-full max-w-2xl py-6 sm:pb-16'>
                <div className='mb-5 grid grid-cols-[1fr_auto] items-center gap-2'>
                    <h1 className='text-3xl font-semibold tracking-tight'>Sandbox</h1>
                    <div className='flex items-center gap-1'>
                        <EvidenceSearch/><BrowserHistory clientId={resultClientId} onShare={shareFinding}/>
                    </div>
                    <div className='col-span-2 flex flex-wrap empty:hidden items-center gap-x-4 gap-y-1 text-xs tabular-nums text-ui-muted'>
                        {capacity && <span className='inline-flex items-center gap-1.5' title={`${capacity.maxSessions} browser slots`}>
                            <span className='size-1.5 rounded-full bg-ui-success' />{capacity.activeSessions} active
                        </span>}
                        {runStats && <><span>{runStats.runs24h} runs today</span><span>{runStats.darkwebRuns24h} onion runs</span></>}
                    </div>
                </div>
                <div className='grid min-w-0 grid-cols-1 gap-3'>
                    <form
                        className='grid min-w-0 grid-cols-1 gap-3'
                        onSubmit={(event) => {
                            event.preventDefault()
                            startRun()
                        }}
                    >
                        <div className='relative flex min-w-0 items-center gap-1 rounded-xl border border-ui-border bg-ui-panel p-1.5 transition focus-within:border-ui-muted'>
                            <Globe2 className='ml-2 size-4 shrink-0 text-ui-muted' aria-hidden />
                            <input
                                id='sandbox-url'
                                aria-label='URL to investigate'
                                value={target}
                                onChange={event => setTarget(event.target.value)}
                                placeholder='Enter a URL'
                                autoCapitalize='none'
                                spellCheck={false}
                                disabled={!formReady}
                                className='h-9 min-w-0 flex-1 bg-transparent px-2 text-sm text-ui-text outline-none placeholder:text-ui-muted'
                            />
                            {lookup.button}
                            <details>
                                <summary className='grid size-9 cursor-pointer list-none place-items-center rounded-lg text-ui-muted transition hover:bg-ui-raised hover:text-ui-text [&::-webkit-details-marker]:hidden' aria-label='Browser metadata' title='Browser settings'>
                                    <SlidersHorizontal className='size-4' />
                                </summary>
                                <div className='absolute top-full right-0 z-20 mt-2 grid max-h-[50dvh] w-full max-w-lg gap-3 overflow-auto rounded-xl border border-ui-border bg-ui-panel p-3 shadow-xl'>
                                    <div className='flex flex-wrap gap-2'>
                                        {browserFingerprints.map(item => (
                                            <button key={item.id} type='button' onClick={() => applyFingerprint(item.id)} className={`rounded-md border px-3 py-2 text-xs font-semibold transition ${customUserAgent.trim() === item.userAgent ? 'border-ui-primary bg-ui-primary/10 text-ui-primary' : 'border-ui-border bg-ui-raised text-ui-text hover:border-ui-primary'}`}>
                                                {item.label}
                                            </button>
                                        ))}
                                    </div>
                                    <div className='grid gap-2 sm:grid-cols-2'>
                                        <BrowserMetadataField label='Width' ariaLabel='Viewport width' value={customViewportWidth} onChange={setCustomViewportWidth} inputMode='numeric' />
                                        <BrowserMetadataField label='Height' ariaLabel='Viewport height' value={customViewportHeight} onChange={setCustomViewportHeight} inputMode='numeric' />
                                        <BrowserMetadataField label='Locale' ariaLabel='Locale' value={customLocale} onChange={setCustomLocale} />
                                        <BrowserMetadataField label='Timezone' ariaLabel='Timezone' value={customTimezoneId} onChange={setCustomTimezoneId} />
                                    </div>
                                    <p className='text-xs text-ui-muted'>Stream resolution · {streamResolution.width} × {streamResolution.height}</p>
                                    <BrowserMetadataField label='Platform' ariaLabel='Platform' value={customPlatform} onChange={setCustomPlatform} />
                                    <label className='grid gap-1 rounded-md border border-ui-border bg-ui-canvas px-3 py-2 focus-within:border-ui-primary'>
                                        <span className='flex items-center justify-between gap-2 text-xs font-semibold uppercase text-ui-muted'><span>User agent</span><span className='normal-case font-medium text-ui-primary'>{activeUserAgentLabel}</span></span>
                                        <textarea value={customUserAgent} onChange={event => setCustomUserAgent(event.target.value)} aria-label='User agent' rows={3} className='min-h-16 resize-y bg-transparent font-mono text-xs text-ui-text outline-none' />
                                    </label>
                                </div>
                            </details>
                            <button type='submit' aria-label='Start' title='Start' disabled={!formReady || !normalizedTarget}
                                className='grid size-9 shrink-0 place-items-center rounded-lg bg-ui-primary text-ui-on-primary transition hover:opacity-90 disabled:cursor-not-allowed disabled:bg-ui-raised disabled:text-ui-muted'>
                                <ArrowRight className='size-4' />
                            </button>
                        </div>
                        <div className='flex min-w-0 items-center gap-2'>
                            <ProfilePicker paid={paidBrowserPlan} profiles={profiles} selectedProfileId={selectedProfile.id} onSelect={setSelectedProfileId} onDelete={deleteProfile} />
                        </div>
                        {paidBrowserPlan && <details>
                            <summary className='w-fit cursor-pointer text-xs text-ui-muted hover:text-ui-text'>Edit profiles</summary>
                            <div className='mt-3 grid gap-3'>
                                <p className='text-xs text-ui-muted'>{profileSyncLabel(profileSyncState)}</p>
                                <div className='flex gap-2'>
                                    <input value={customProfileName} onChange={event => setCustomProfileName(event.target.value)} placeholder='Profile name' className='h-9 rounded-md border border-ui-border bg-ui-canvas px-3 text-sm text-ui-text outline-none' />
                                    <button type='button' onClick={saveProfile} className='grid h-9 w-9 place-items-center rounded-md border border-ui-border text-ui-text transition hover:border-ui-primary' aria-label='Save profile'>
                                        <Plus className='h-4 w-4' />
                                    </button>
                                </div>
                                <ProfileToolEditor
                                    profile={selectedProfile}
                                    locked={!paidBrowserPlan || isDefaultProfile(selectedProfile.id)}
                                    toolName={customToolName}
                                    toolUrl={customToolUrl}
                                    onToolName={setCustomToolName}
                                    onToolUrl={setCustomToolUrl}
                                    onAddTool={addToolToSelectedProfile}
                                    onRemoveTool={removeToolFromSelectedProfile}
                                />
                            </div>
                        </details>}
                    </form>
                    {lookup.panel}
                    <HistoryPanel history={history} quotaStatus={quotaStatus} embedded historyReady={historyReady} onDelete={deleteHistory} onRetry={retryHistory} onShare={shareFinding} />
                </div>
            </section>
        </main>
    )
}
