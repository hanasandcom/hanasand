'use client'

import { useEffect, useState } from 'react'
import HomepageAgents from './homepageAgents'
import { Check, LoaderCircle, Pause, Play, Terminal } from 'lucide-react'

const scenes = [
    {
        label: 'VMs', prompt: 'List my VMs and their hosts.',
        command: 'list_my_vms()', columns: ['VM', 'Host', 'State'],
        rows: [['web-01', 'oslo-01', 'Running'], ['worker-02', 'oslo-02', 'Running'], ['staging', 'oslo-01', 'Stopped']],
        answer: 'Two VMs are running. Staging is stopped.',
    },
    {
        label: 'Hosts', prompt: 'Which host is busiest?',
        command: 'list_hosts()', columns: ['Host', 'VMs', 'CPU'],
        rows: [['oslo-02', '1', '68%'], ['oslo-01', '2', '24%'], ['bergen-01', '0', '4%']],
        answer: 'oslo-02 leads at 68% CPU. It runs worker-02.',
    },
    {
        label: 'Subagents', prompt: 'Use two agents to check worker-02.',
        command: 'Spawn 2 subagents', columns: ['Agent', 'Task', 'Result'],
        rows: [['Agent 1', 'Read logs', 'Build started'], ['Agent 2', 'Check CPU', '68% in use']],
        answer: 'The CPU spike started when the build began.',
    },
]

function timeline(scene: typeof scenes[number]) {
    const frames = []
    const agents = scene.label === 'Subagents'
    for (let i = 0; i <= scene.prompt.length; i++) {
        frames.push({ prompt: scene.prompt.slice(0, i), command: '', rows: 0, done: 0, answer: '', delay: i === scene.prompt.length ? 350 : 42 })
    }
    const { prompt, command, rows, answer } = scene
    for (let i = 1; i <= command.length; i++) {
        frames.push({ prompt, command: command.slice(0, i), rows: 0, done: 0, answer: '', delay: i === command.length ? 650 : 48 })
    }
    for (let i = 1; i <= rows.length; i++) {
        frames.push({ prompt, command, rows: i, done: agents ? 0 : i, answer: '', delay: agents ? (i === rows.length ? 1600 : 400) : 240 })
    }
    if (agents) {
        for (let i = 1; i <= rows.length; i++) {
            frames.push({ prompt, command, rows: rows.length, done: i, answer: '', delay: 650 })
        }
    }
    for (let i = 1; i <= answer.length; i++) {
        frames.push({ prompt, command, rows: rows.length, done: rows.length, answer: answer.slice(0, i), delay: i === answer.length ? 3200 : 24 })
    }
    return frames
}

const sequences = scenes.map(timeline)

export default function HomepageTerminal() {
    const [agent, setAgent] = useState<number | null>(null)
    const [playing, setPlaying] = useState(false)
    const [position, setPosition] = useState({ scene: 0, step: sequences[0].length - 1 })
    const { scene, step } = position
    const current = scenes[scene]
    const sequence = sequences[scene]
    const frame = sequence[step]
    const busy = frame.done < current.rows.length
    const cursor = playing && step < sequence.length - 1
        ? <span aria-hidden className='ml-1 inline-block h-4 w-2 translate-y-0.5 bg-emerald-300 motion-safe:animate-pulse' />
        : null

    useEffect(() => {
        const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
        function start() {
            setAgent(null)
            setPlaying(!motion.matches)
            setPosition({ scene: 0, step: motion.matches ? sequences[0].length - 1 : 0 })
        }
        start()
        motion.addEventListener('change', start)
        return () => motion.removeEventListener('change', start)
    }, [])

    useEffect(() => {
        if (!playing) return
        const timer = window.setTimeout(() => {
            setPosition(step + 1 < sequence.length
                ? { scene, step: step + 1 }
                : { scene: (scene + 1) % scenes.length, step: 0 })
        }, frame.delay)
        return () => window.clearTimeout(timer)
    }, [frame.delay, playing, scene, sequence.length, step])

    return (
        <div role='group' aria-label='Hanasand AI terminal examples'
            className='min-w-0 overflow-hidden rounded-2xl border border-ui-border bg-[#101312] font-mono text-[13px] text-zinc-100 sm:text-sm'>
            <div className='flex min-h-16 items-center gap-2 border-b border-white/10 bg-white/[0.035] pl-4 pr-2 sm:pl-6'>
                <Terminal size={17} aria-hidden className='shrink-0 text-emerald-300' />
                <span className='flex-1'>{frame.prompt}{!frame.command && cursor}</span>
                <button type='button' aria-label={playing ? 'Pause animation' : 'Play animation'}
                    onClick={() => { setAgent(null); setPlaying(!playing) }} className='grid size-10 shrink-0 place-items-center rounded-lg text-zinc-300 hover:bg-white/10'>
                    {playing ? <Pause size={16} /> : <Play size={16} />}
                </button>
            </div>
            <div className='min-h-72 p-4 leading-6 sm:p-6'>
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
                            setPlaying(false)
                            setPosition({ scene, step: sequence.length - 1 })
                        }} />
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
            </div>
            <div className='flex border-t border-white/10 font-sans text-sm'>
                {scenes.map(({ label }, index) => (
                    <button key={label} type='button' aria-pressed={scene === index}
                        onClick={() => {
                            setAgent(null)
                            setPosition({ scene: index, step: playing ? 0 : sequences[index].length - 1 })
                        }}
                        className='min-h-12 flex-1 border-t-2 border-transparent text-zinc-400 hover:text-white aria-pressed:border-emerald-300 aria-pressed:bg-white/5 aria-pressed:text-white'>
                        {label}
                    </button>
                ))}
            </div>
        </div>
    )
}
