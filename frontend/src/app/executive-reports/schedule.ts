type Cadence = 'weekly' | 'monthly'

function utcStamp(time: number) {
    return new Date(time).toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z'
}

export function reviewCalendar(days: number, start: number, cadence: Cadence, now: number) {
    if (![7, 30].includes(days) || !Number.isFinite(start) || start <= now) return null
    const stamp = utcStamp(start)
    const monthly = cadence === 'monthly'
    const day = new Date(start).getUTCDate()
    // Use the last day of shorter months instead of skipping the review.
    const rule = monthly ? 'MONTHLY;BYMONTHDAY=' + day + ',-1;BYSETPOS=1' : 'WEEKLY'
    return [
        'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Hanasand//Executive reports//EN',
        'BEGIN:VEVENT', 'UID:report-' + days + '-' + cadence + '-' + stamp + '@hanasand.com', 'DTSTAMP:' + utcStamp(now),
        'DTSTART:' + stamp, 'DURATION:PT15M', 'RRULE:FREQ=' + rule,
        'SUMMARY:Review Hanasand exposure report', 'URL:https://hanasand.com/executive-reports?days=' + days,
        'BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:-PT10M', 'DESCRIPTION:Review Hanasand exposure report', 'END:VALARM',
        'END:VEVENT', 'END:VCALENDAR', '',
    ].join('\r\n')
}
