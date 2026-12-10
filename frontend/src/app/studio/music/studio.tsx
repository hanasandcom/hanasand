'use client'

import Image from 'next/image'
import { useState } from 'react'
import IdentitySignInLink from '@/components/header/identitySignInLink'
import type { Track } from './track-row'
import MusicGenerationPanel from './generation-panel'
import DraftLibraryPanel from './draft-library'
import MusicNavigation, { type MusicSection } from './music-navigation'
import useMusicLibrary from './use-music-library'
import useMusicGeneration from './use-music-generation'

export default function MusicStudio() {
    const [section, setSection] = useState<MusicSection>('drafts')
    const library = useMusicLibrary(section)
    const generation = useMusicGeneration({
        categories: library.categories,
        onRefresh: library.refreshItems,
        onSectionChange: setSection,
        onAuthRequired: library.setAuthRequired,
    })
    const showGenerator = section === 'drafts'

    return (
        <main className='flex h-full min-h-0 flex-col overflow-hidden bg-ui-canvas px-4 pb-4 pt-5 text-ui-text md:px-8'>
            <div className='mx-auto flex min-h-0 w-full max-w-7xl flex-1 flex-col'>
                <MusicHeader />
                <GeneratorStatus
                    authRequired={library.authRequired}
                    ready={generation.generatorReady}
                    message={generation.generatorMessage}
                />
                <MusicNavigation section={section} onChange={setSection} />
                <div
                    className={`grid min-h-0 flex-1 gap-4 ${showGenerator ? 'md:grid-cols-2' : 'grid-cols-1'}`}
                >
                    {showGenerator ? (
                        <MusicGenerationPanel
                            prompt={generation.prompt}
                            lyrics={generation.lyrics}
                            lyricsOpen={generation.lyricsOpen}
                            optionsOpen={generation.optionsOpen}
                            bpm={generation.bpm}
                            duration={generation.duration}
                            thinking={generation.thinking}
                            busy={generation.busy}
                            status={generation.status}
                            remixSource={generation.remixSource}
                            onPromptChange={generation.setPrompt}
                            onLyricsChange={generation.setLyrics}
                            onLyricsToggle={() =>
                                generation.setLyricsOpen(value => !value)
                            }
                            onOptionsToggle={() =>
                                generation.setOptionsOpen(value => !value)
                            }
                            onBpmChange={generation.setBpm}
                            onDurationChange={generation.setDuration}
                            onThinkingChange={generation.setThinking}
                            onGenerate={() => void generation.generate()}
                            onEnhance={() => void generation.enhance()}
                            onCancelRemix={() => generation.setRemixSource(null)}
                        />
                    ) : null}
                    <DraftLibraryPanel
                        section={section}
                        items={library.items}
                        categories={library.categories}
                        customCategories={library.customCategories}
                        query={library.draftQuery}
                        categoryFilter={library.categoryFilter}
                        loadError={library.loadError}
                        authRequired={library.authRequired}
                        onQueryChange={library.setDraftQuery}
                        onCategoryFilterChange={library.setCategoryFilter}
                        onRefresh={() => void library.loadItems()}
                        onCreateCategory={library.createCategory}
                        onDeleteCategory={library.deleteCategory}
                        onArchive={track => void library.mutate(track, 'archive')}
                        onRestore={track => void library.mutate(track, 'restore')}
                        onMove={(track, destination) =>
                            void library.mutate(track, 'move', destination)
                        }
                        onRemix={track => remixTrack(track, generation, setSection)}
                        onSaveEdit={library.saveDraft}
                    />
                </div>
            </div>
        </main>
    )
}

function MusicHeader() {
    return (
        <header className='mb-5 flex shrink-0 items-center justify-between gap-4'>
            <div className='flex items-center gap-3'>
                <Image
                    src='/hanasand-logo-transparent.png'
                    alt=''
                    width={38}
                    height={38}
                    className='h-9 w-9 object-contain'
                    priority
                />
                <div>
                    <p className='text-[11px] font-semibold uppercase tracking-[0.22em] text-ui-muted'>
                        Hanasand
                    </p>
                    <h1 className='text-xl font-semibold tracking-tight'>Music</h1>
                </div>
            </div>
        </header>
    )
}

type GenerationStatusProps = {
    authRequired: boolean
    ready: boolean | null
    message: string
}

function GeneratorStatus({ authRequired, ready, message }: GenerationStatusProps) {
    if (authRequired)
        return (
            <div
                role='alert'
                className='mb-5 rounded-xl border border-red-500/25 bg-red-500/5 px-4 py-3 text-sm text-red-300'
            >
                Login required.{' '}
                <IdentitySignInLink
                    returnToPath='/studio/music'
                    className='font-semibold underline underline-offset-2'
                >
                    Sign in
                </IdentitySignInLink>
            </div>
        )
    if (ready !== false) return null
    return (
        <div
            role='alert'
            className='mb-5 rounded-xl border border-red-500/25 bg-red-500/5 px-4 py-3 text-sm text-red-300'
        >
            {message || 'Local generator offline'}
        </div>
    )
}

function remixTrack(
    track: Track,
    generation: ReturnType<typeof useMusicGeneration>,
    onSectionChange: (section: MusicSection) => void,
) {
    generation.setRemixSource(track)
    generation.setPrompt(track.prompt || 'Create a new version inspired by this track.')
    onSectionChange('drafts')
}
