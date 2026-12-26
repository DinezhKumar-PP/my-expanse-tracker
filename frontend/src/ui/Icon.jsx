const PATHS = {
  plus: 'M12 5v14 M5 12h14',
  arrow: 'M5 12h14 M13 6l6 6-6 6',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  chevron: 'M9 6l6 6-6 6',
  close: 'M6 6l12 12 M18 6 6 18',
  refresh: 'M19.5 12a7.5 7.5 0 1 1-2.2-5.3L19.5 9 M19.5 4.5V9H15',
  away: 'M7.5 16.5l9-9 M9 7.5h7.5V15',
  pencil: 'm5 19 1-4L16.2 4.8a1.7 1.7 0 0 1 2.4 0l.6.6a1.7 1.7 0 0 1 0 2.4L9 18Z M14.5 6.5l3 3',
  trash: 'M5 7h14 M9.5 7V4.5h5V7 M7 7l.8 12h8.4L17 7 M10.3 10.5v5 M13.7 10.5v5',
  search: 'M10.5 17a6.5 6.5 0 1 1 0-13 6.5 6.5 0 0 1 0 13Z M15.5 15.5 20 20',
  overview: 'M4.5 4.5h6v8h-6Z M13.5 4.5h6v5h-6Z M13.5 12.5h6v7h-6Z M4.5 15.5h6v4h-6Z',
  spending: 'M12 3.5a8.5 8.5 0 1 0 8.5 8.5H12Z M15.5 3.9a8.5 8.5 0 0 1 4.6 4.6h-4.6Z',
  ledger: 'M5 4.5h14v15H5Z M5 9h14 M10 9v10.5 M13 13h3 M13 16h3',
  past: 'M3.5 12a8.5 8.5 0 1 0 2.7-6.2L3.5 8.3 M3.5 4v4.3h4.3 M12 7.5V12l3.2 2',
  targets: 'M12 20.5a8.5 8.5 0 1 1 0-17 8.5 8.5 0 0 1 0 17Z M12 16.2a4.2 4.2 0 1 1 0-8.4 4.2 4.2 0 0 1 0 8.4Z M12 12h.01',
  options: 'M4 8h7.5 M16.5 8H20 M14 10.5a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5Z M4 16h2.5 M11.5 16H20 M9 18.5a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5Z',
  logout: 'M10 4.5H5.5v15H10 M14 8l4 4-4 4 M18 12h-8',
  calendar: 'M4.5 6.5h15v13h-15Z M4.5 10.5h15 M8.5 4v4 M15.5 4v4',
}

export default function Icon({ name }) {
  return <svg className="icon" viewBox="0 0 24 24" aria-hidden="true"><path d={PATHS[name]} /></svg>
}
