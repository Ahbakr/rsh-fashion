const P = {
  search: 'M11 4a7 7 0 1 1 0 14 7 7 0 0 1 0-14zM16.2 16.2L21 21',
  user: 'M12 4a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM4.5 20.5c.8-3.8 3.8-5.5 7.5-5.5s6.700 1.700 7.5 5.500',
  heart: 'M12 20S3.500 15 3.500 9.200C3.500 6.600 5.500 4.800 7.900 4.800c1.800 0 3.300 1 4.100 2.500.8-1.500 2.300-2.500 4.100-2.500 2.400 0 4.400 1.800 4.400 4.400C20.500 15 12 20 12 20z',
  bag: 'M5.500 8h13l1 12.500h-15zM8.700 10.500V7a3.300 3.300 0 0 1 6.600 0v3.500',
  menu: 'M3.500 7h17M3.500 12h17M3.500 17h17',
}

export function Icon({ name, filled }: { name: keyof typeof P; filled?: boolean }) {
  return (
    <svg className="ico" viewBox="0 0 24 24" fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={P[name]} />
    </svg>
  )
}
