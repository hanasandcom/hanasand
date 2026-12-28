'use client'

import { useEffect, useState } from 'react'
import HomepageAgents from './homepageAgents'
import { Check, LoaderCircle, Pause, Play, Terminal } from 'lucide-react'

import styles from './bakeryDesktop.module.css'
import HomepageBakery from './homepageBakery'
import HomepageExamples from './homepageExamples'
import { durations, scenes, sequences } from './homepageScenes'

export default function HomepageTerminal() {
    const [agent, setAgent] = useState<number | null>(null)
    const [playing, setPlaying] = useState(false)
    const [interaction, setInteraction] = useState(0)
    const hold = () => setInteraction(value => value + 1)
    const [log, setLog] = useState(false)
    const [position, setPosition] = useState({ scene: 0, elapsed: durations[0] })
    const { scene, elapsed } = position
    const current = scenes[scene]
    const sequence = sequences[scene]
    const frame = sequence.find(item => item.end > elapsed) ?? sequence[sequence.length - 1]
    const busy = frame.done < current.rows.length
    const cursor = playing && frame !== sequence[sequence.length - 1]
        ? <span aria-hidden className='ml-1 inline-block h-4 w-2 translate-y-0.5 bg-emerald-300 motion-safe:animate-pulse' />
        : null

    useEffect(() => {
        const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
        function start() {
            setAgent(null)
            setInteraction(0)
            setLog(false)
            setPlaying(!motion.matches)
            setPosition({ scene: 0, elapsed: motion.matches ? durations[0] : 0 })
        }
        start()
        motion.addEventListener('change', start)
        return () => motion.removeEventListener('change', start)
    }, [])

    useEffect(() => {
        if (!playing || !interaction) return
        const timer = window.setTimeout(() => {
            setAgent(null)
            setLog(false)
            setInteraction(0)
        }, 10000)
        return () => window.clearTimeout(timer)
    }, [interaction, playing])

    useEffect(() => {
        if (!playing || interaction) return
        let previous = performance.now()
        const timer = window.setInterval(() => {
            const now = performance.now()
            const delta = now - previous
            previous = now
            if (document.hidden) return
            setPosition(({ scene, elapsed }) => elapsed + delta < durations[scene]
                ? { scene, elapsed: elapsed + delta }
                : { scene: (scene + 1) % scenes.length, elapsed: 0 })
        }, 32)
        return () => window.clearInterval(timer)
    }, [playing, interaction])

    return (
        <div role='group' aria-label='Hanasand AI terminal examples'
            className='min-w-0 overflow-hidden rounded-2xl border border-ui-border bg-[#101312] font-mono text-[13px] text-zinc-100 sm:text-sm'>
            {current.label === 'Bakery' && <link rel='preload' as='image' href='/bakery-croissant.jpg' />}
            <div className='flex min-h-16 items-center gap-2 border-b border-white/10 bg-white/[0.035] pl-4 pr-2 sm:pl-6'>
                <Terminal size={17} aria-hidden className='shrink-0 text-emerald-300' />
                <span className='flex-1'>{frame.prompt}{!frame.command && cursor}</span>
                <button type='button' aria-label={playing ? 'Pause animation' : 'Play animation'}
                    onClick={() => { setAgent(null); setLog(false); setInteraction(0); setPlaying(!playing) }} className='grid size-10 shrink-0 place-items-center rounded-lg text-zinc-300 hover:bg-white/10'>
                    {playing ? <Pause size={16} /> : <Play size={16} />}
                </button>
            </div>
            <div className={styles.stage}>
                <div className={current.label === 'Bakery' && !log ? styles.split : undefined}>
                    <div className='min-h-72 p-4 leading-6 sm:min-h-80 sm:p-6'>
                        <div className='flex flex-wrap items-center gap-2'>
                            <span className='text-emerald-300'>Hanasand AI</span>
                            {frame.command && <span>{frame.command}{!frame.rows && cursor}</span>}
                            {frame.command === current.command && (busy && playing
                                ? <LoaderCircle aria-label='Running' size={14} className='motion-safe:animate-spin' />
                                : !busy && <Check aria-label='Complete' size={15} className='text-emerald-300' />)}
                        </div>
                        {current.label === 'Subagents' ? (
                            <HomepageAgents count={frame.rows} done={frame.done} selected={agent} playing={playing}
                                onSelect={index => {
                                    setAgent(index)
                                    hold()
                                    setPosition({ scene, elapsed: durations[scene] })
                                }} />
                        ) : !current.columns ? (
                            <ol aria-label={current.label} className='mt-3 space-y-2 text-xs leading-5 sm:text-[13px]'>
                                {current.rows.slice(0, frame.rows).map(([line, output], index) => (
                                    <li key={line}>
                                        <div className='flex gap-2'>
                                            {index < frame.done
                                                ? <Check aria-hidden size={14} className='mt-0.5 shrink-0 text-emerald-300' />
                                                : <span className='text-emerald-300'>$</span>}
                                            <span>{index < frame.done ? line : <>{frame.line}{cursor}</>}</span>
                                        </div>
                                        {index === frame.done - 1 &&
                                        <div className='pl-5 text-emerald-300'>{output}</div>}
                                    </li>
                                ))}
                            </ol>
                        ) : frame.rows > 0 && (
                            <table aria-label={current.label} className='mt-4 w-full text-left text-xs sm:text-sm'>
                                <thead><tr>{current.columns.map(column => (
                                    <th key={column} scope='col' className='pb-2 font-normal text-zinc-400 last:text-right'>{column}</th>
                                ))}</tr></thead>
                                <tbody>{current.rows.slice(0, frame.rows).map(([name, task, result], index) => (
                                    <tr key={name} className='border-t border-white/10'>
                                        <td className='py-2'>{name}</td>
                                        <td>{task}</td>
                                        <td className='text-right text-emerald-300'>{index < frame.done ? result : 'Working…'}</td>
                                    </tr>
                                ))}</tbody>
                            </table>
                        )}
                        {agent === null && frame.answer && <p className='mt-4 text-zinc-200'>{frame.answer}{cursor}</p>}
                        {log && frame.preview && <button className='mt-2 text-emerald-300 underline' onClick={() => { setLog(false); hold() }}>Show preview</button>}
                    </div>
                    {current.label === 'Bakery' && !log && <div className={styles.desktop}>
                        <div className={styles.monitor}>
                            <div className={styles.screen}>
                                {frame.preview ? <HomepageBakery pause={hold} showLog={() => setLog(true)} /> :
                                    <span className={styles.boot}>web-01<span className='motion-safe:animate-pulse'>_</span></span>}
                            </div>
                        </div>
                        <div className={styles.stand} />
                    </div>}
                </div>
            </div>
            <HomepageExamples scene={scene} progress={elapsed / durations[scene]} onSelect={index => {
                setInteraction(0)
                setLog(false)
                setAgent(null)
                setPosition({ scene: index, elapsed: playing ? 0 : durations[index] })
            }} />
        </div>
    )
}
