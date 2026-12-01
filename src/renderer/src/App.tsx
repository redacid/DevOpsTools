import { lazy, Suspense, useEffect, useState, type ComponentType } from 'react'
import { t } from './i18n'
import {
  ActionIcon,
  AppShell,
  Badge,
  Collapse,
  Button,
  Burger,
  Center,
  Group,
  Kbd,
  Loader,
  NavLink,
  ScrollArea,
  Text,
  ThemeIcon,
  Title,
  UnstyledButton,
  Tooltip,
  useMantineColorScheme
} from '@mantine/core'
import { useDisclosure } from '@mantine/hooks'
import {
  IconAntenna,
  IconBinary,
  IconColorPicker,
  IconChevronRight,
  IconCpu,
  IconDeviceDesktop,
  IconFileCode,
  IconPackage,
  IconListDetails,
  IconMoon,
  IconNetwork,
  IconRegex,
  IconSearch,
  IconSettings,
  IconStar,
  IconStarFilled,
  IconSun,
  IconTransform,
  IconWorldSearch,
  IconKey,
  IconCertificate,
  IconWorldWww,
  IconPlugConnected,
  IconCalendarTime,
  IconClockHour4,
  IconFingerprint,
  IconDice5,
  IconGitCompare,
  IconLock,
  IconWorldUpload,
  IconActivityHeartbeat,
  IconLink,
  IconRuler2,
  IconQrcode,
  type Icon
} from '@tabler/icons-react'
import SystemInfoPage from './pages/SystemInfoPage'
import LogsPage from './pages/LogsPage'
import SettingsPage from './pages/SettingsPage'
import TasksPage from './pages/tasks/TasksPage'
import SudoPrompt from './SudoPrompt'
import { useSaved } from './saved'
import './app.css'
import CommandPalette from './CommandPalette'
import UpdateNotifier from './UpdateNotifier'
import { setUpdateCount, useUpdateCount } from './updates'

// Tools are loaded on first open so their editors and parsers don't slow down startup.
const SubnetCalculatorPage = lazy(() => import('./pages/tools/SubnetCalculatorPage'))
const WhoisPage = lazy(() => import('./pages/tools/WhoisPage'))
const Base64Page = lazy(() => import('./pages/tools/Base64Page'))
const FormatConverterPage = lazy(() => import('./pages/tools/FormatConverterPage'))
const RegexTesterPage = lazy(() => import('./pages/tools/RegexTesterPage'))
const NumberBaseConverterPage = lazy(() => import('./pages/tools/NumberBaseConverterPage'))
const SpiralAntennaPage = lazy(() => import('./pages/tools/SpiralAntennaPage'))
const ColorPickerPage = lazy(() => import('./pages/tools/ColorPickerPage'))
const QrPage = lazy(() => import('./pages/tools/QrPage'))
const UnitsPage = lazy(() => import('./pages/tools/UnitsPage'))
const UrlToolPage = lazy(() => import('./pages/tools/UrlToolPage'))
const PingPage = lazy(() => import('./pages/tools/PingPage'))
const HttpClientPage = lazy(() => import('./pages/tools/HttpClientPage'))
const K8sSecretPage = lazy(() => import('./pages/tools/K8sSecretPage'))
const DiffPage = lazy(() => import('./pages/tools/DiffPage'))
const GeneratorsPage = lazy(() => import('./pages/tools/GeneratorsPage'))
const HashPage = lazy(() => import('./pages/tools/HashPage'))
const TimestampPage = lazy(() => import('./pages/tools/TimestampPage'))
const CronPage = lazy(() => import('./pages/tools/CronPage'))
const PortCheckPage = lazy(() => import('./pages/tools/PortCheckPage'))
const DnsPage = lazy(() => import('./pages/tools/DnsPage'))
const TlsPage = lazy(() => import('./pages/tools/TlsPage'))
const JwtPage = lazy(() => import('./pages/tools/JwtPage'))

interface Page {
  id: string
  label: string
  icon: Icon
  component: ComponentType
  /** Mantine palette colour for the icon and active highlight. */
  color: string
}

interface Section {
  title: string
  /**
   * Keep pages mounted (hidden) after leaving them, so their input survives switching pages.
   * Installer pages remount instead, to reload tasks and settings from disk.
   */
  keepAlive: boolean
  pages: Page[]
}

const SECTIONS: Section[] = [
  {
    title: t('Installer'),
    keepAlive: false,
    pages: [
      {
        id: 'packages',
        label: t('Packages'),
        icon: IconPackage,
        component: TasksPage,
        color: 'blue'
      },
      {
        id: 'sysinfo',
        label: t('System information'),
        icon: IconCpu,
        component: SystemInfoPage,
        color: 'cyan'
      },
      { id: 'logs', label: t('Logs'), icon: IconListDetails, component: LogsPage, color: 'indigo' },
      {
        id: 'settings',
        label: t('Settings'),
        icon: IconSettings,
        component: SettingsPage,
        color: 'gray'
      }
    ]
  },
  {
    title: t('Network'),
    keepAlive: true,
    pages: [
      {
        id: 'subnet',
        label: t('Subnet Calculator'),
        icon: IconNetwork,
        component: SubnetCalculatorPage,
        color: 'teal'
      },
      {
        id: 'whois',
        label: t('WHOIS Lookup'),
        icon: IconWorldSearch,
        component: WhoisPage,
        color: 'violet'
      },
      {
        id: 'dns',
        label: t('DNS Lookup'),
        icon: IconWorldWww,
        component: DnsPage,
        color: 'cyan'
      },
      {
        id: 'ports',
        label: t('Port Check'),
        icon: IconPlugConnected,
        component: PortCheckPage,
        color: 'orange'
      },
      {
        id: 'ping',
        label: t('Ping & Traceroute'),
        icon: IconActivityHeartbeat,
        component: PingPage,
        color: 'red'
      },
      {
        id: 'tls',
        label: t('TLS Certificate'),
        icon: IconCertificate,
        component: TlsPage,
        color: 'green'
      },
      {
        id: 'http',
        label: t('HTTP Client'),
        icon: IconWorldUpload,
        component: HttpClientPage,
        color: 'blue'
      }
    ]
  },
  {
    title: t('Security'),
    keepAlive: true,
    pages: [
      {
        id: 'jwt',
        label: t('JWT Encoder & Decoder'),
        icon: IconKey,
        component: JwtPage,
        color: 'indigo'
      },
      {
        id: 'hash',
        label: t('Hash & Checksum'),
        icon: IconFingerprint,
        component: HashPage,
        color: 'teal'
      },
      {
        id: 'generators',
        label: t('Generators'),
        icon: IconDice5,
        component: GeneratorsPage,
        color: 'pink'
      },
      {
        id: 'k8ssecret',
        label: t('Kubernetes Secret'),
        icon: IconLock,
        component: K8sSecretPage,
        color: 'blue'
      }
    ]
  },
  {
    title: t('Data & text'),
    keepAlive: true,
    pages: [
      {
        id: 'converter',
        label: t('Format Converter'),
        icon: IconFileCode,
        component: FormatConverterPage,
        color: 'yellow'
      },
      {
        id: 'diff',
        label: t('Text Diff'),
        icon: IconGitCompare,
        component: DiffPage,
        color: 'orange'
      },
      {
        id: 'regex',
        label: t('Regex Tester'),
        icon: IconRegex,
        component: RegexTesterPage,
        color: 'grape'
      },
      {
        id: 'base64',
        label: t('Base64 Tool'),
        icon: IconTransform,
        component: Base64Page,
        color: 'cyan'
      },
      {
        id: 'url',
        label: t('URL Encoder & Parser'),
        icon: IconLink,
        component: UrlToolPage,
        color: 'teal'
      },
      {
        id: 'numbase',
        label: t('Number Base Converter'),
        icon: IconBinary,
        component: NumberBaseConverterPage,
        color: 'lime'
      },
      {
        id: 'units',
        label: t('Units & Transfer'),
        icon: IconRuler2,
        component: UnitsPage,
        color: 'orange'
      },
      {
        id: 'timestamp',
        label: t('Unix Timestamp'),
        icon: IconClockHour4,
        component: TimestampPage,
        color: 'blue'
      },
      {
        id: 'cron',
        label: t('Cron Expression'),
        icon: IconCalendarTime,
        component: CronPage,
        color: 'violet'
      }
    ]
  },
  {
    title: t('Other'),
    keepAlive: true,
    pages: [
      {
        id: 'color',
        label: t('Color Picker'),
        icon: IconColorPicker,
        component: ColorPickerPage,
        color: 'pink'
      },
      {
        id: 'qr',
        label: t('QR Code'),
        icon: IconQrcode,
        component: QrPage,
        color: 'dark'
      },
      {
        id: 'antenna',
        label: t('Spiral Antenna Calculator'),
        icon: IconAntenna,
        component: SpiralAntennaPage,
        color: 'red'
      }
    ]
  }
]

const ALL_PAGES = SECTIONS.flatMap((s) =>
  s.pages.map((p) => ({ ...p, keepAlive: s.keepAlive, section: s.title }))
)

const SCHEMES = [
  { value: 'auto', label: t('System theme'), icon: IconDeviceDesktop },
  { value: 'light', label: t('Light theme'), icon: IconSun },
  { value: 'dark', label: t('Dark theme'), icon: IconMoon }
] as const

/** Cycles system → light → dark; Mantine keeps the choice in localStorage. */
function ThemeToggle(): React.JSX.Element {
  const { colorScheme, setColorScheme } = useMantineColorScheme()
  const i = SCHEMES.findIndex((s) => s.value === colorScheme)
  const cur = SCHEMES[Math.max(0, i)]
  const next = SCHEMES[(Math.max(0, i) + 1) % SCHEMES.length]
  return (
    <Tooltip label={`${cur.label} · click for ${next.label.toLowerCase()}`}>
      <ActionIcon
        variant="default"
        size="lg"
        onClick={() => setColorScheme(next.value)}
        aria-label={t('Theme')}
      >
        <cur.icon size={18} stroke={1.6} />
      </ActionIcon>
    </Tooltip>
  )
}

const loading = (
  <Center h={200}>
    <Loader size="sm" />
  </Center>
)

export default function App(): React.JSX.Element {
  const [activeId, setActiveId] = useState('packages')
  // Kept-alive pages opened so far; they stay mounted while hidden.
  const [opened, setOpened] = useState<string[]>([])
  const [navOpened, { toggle }] = useDisclosure(true)
  const updates = useUpdateCount()
  const [paletteOpened, palette] = useDisclosure(false)
  const [favorites, setFavorites] = useSaved<string[]>('nav.favorites', [])
  const [recent, setRecent] = useSaved<string[]>('nav.recent', [])
  // Only Installer (and Favorites) start open; the rest unfold on click or when one of their
  // pages is opened from elsewhere (Ctrl+K, tray).
  const [expanded, setExpanded] = useState(() => new Set([t('Installer'), t('Favorites')]))
  const toggleSection = (title: string): void =>
    setExpanded((cur) => {
      const next = new Set(cur)
      if (next.has(title)) next.delete(title)
      else next.add(title)
      return next
    })
  const toggleFavorite = (id: string): void =>
    setFavorites((f) => (f.includes(id) ? f.filter((x) => x !== id) : [...f, id]))
  // The global hotkey (Settings) brings the window up with the page switcher open.
  useEffect(() => window.api.onOpenPalette(palette.open), [palette.open])
  // Ctrl+K from anywhere, including text fields and code editors (CodeMirror would otherwise take
  // the key first), so the listener runs in the capture phase.
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        e.stopPropagation()
        palette.toggle()
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [palette])

  // The main process checks packages in the background and pushes the count.
  useEffect(() => {
    window.api.packages.updateCount().then((n) => n && setUpdateCount(n))
    return window.api.packages.onUpdateCount(setUpdateCount)
  }, [])

  const active = ALL_PAGES.find((p) => p.id === activeId) ?? ALL_PAGES[0]

  const open = (id: string): void => {
    setActiveId(id)
    const section = SECTIONS.find((s) => s.pages.some((p) => p.id === id))?.title
    if (section)
      setExpanded((cur) =>
        cur.has(section) || favorites.includes(id) ? cur : new Set(cur).add(section)
      )
    if (ALL_PAGES.find((p) => p.id === id)?.keepAlive) {
      setRecent((r) => [id, ...r.filter((x) => x !== id)].slice(0, 5))
    }
    if (ALL_PAGES.find((p) => p.id === id)?.keepAlive) {
      setOpened((o) => (o.includes(id) ? o : [...o, id]))
    }
  }

  // Tray menu and notifications can ask for a page.
  useEffect(() => window.api.onNavigate((id) => open(id)))

  const mounted = ALL_PAGES.filter((p) =>
    p.keepAlive ? opened.includes(p.id) || p.id === activeId : p.id === activeId
  )

  return (
    <AppShell
      header={{ height: 48 }}
      navbar={{ width: 260, breakpoint: 0, collapsed: { desktop: !navOpened } }}
      padding="md"
    >
      <AppShell.Header>
        <Group h="100%" px="md" gap="sm">
          <Burger opened={navOpened} onClick={toggle} size="sm" />
          <Title order={4}>{t('DevOps Tools')}</Title>
          <Tooltip label={`Version ${__APP_VERSION__}, commit ${__APP_COMMIT__}`}>
            <Text size="xs" c="dimmed" ff="monospace" mt={3} ml={-6}>
              v{__APP_VERSION__} · {__APP_COMMIT__}
            </Text>
          </Tooltip>
          <ThemeIcon variant="light" color={active.color} size="md" radius="md">
            <active.icon size={16} stroke={1.6} />
          </ThemeIcon>
          <Text c="dimmed" size="sm" ml={-4} style={{ flex: 1 }}>
            {active.label}
          </Text>
          <Button
            variant="default"
            size="xs"
            leftSection={<IconSearch size={14} />}
            rightSection={<Kbd size="xs">Ctrl K</Kbd>}
            onClick={palette.open}
            c="dimmed"
            fw={400}
          >
            {t('Go to page')}
          </Button>
          <ThemeToggle />
        </Group>
      </AppShell.Header>

      <AppShell.Navbar p="xs">
        <ScrollArea>
          {[
            ...(favorites.length
              ? [
                  {
                    title: t('Favorites'),
                    pages: favorites
                      .map((id) => ALL_PAGES.find((p) => p.id === id))
                      .filter((p): p is (typeof ALL_PAGES)[number] => !!p)
                  }
                ]
              : []),
            ...SECTIONS
          ].map((section) => (
            <div key={section.title}>
              <UnstyledButton
                onClick={() => toggleSection(section.title)}
                w="100%"
                px="sm"
                py={6}
                mt={6}
                mb={2}
                className="nav-section"
                aria-expanded={expanded.has(section.title)}
              >
                <Group gap={6} wrap="nowrap">
                  <IconChevronRight
                    size={14}
                    stroke={2.2}
                    style={{
                      transition: 'transform 150ms',
                      transform: expanded.has(section.title) ? 'rotate(90deg)' : undefined
                    }}
                  />
                  <Text size="xs" fw={800} tt="uppercase" style={{ flex: 1, letterSpacing: 0.6 }}>
                    {section.title}
                  </Text>
                  {!expanded.has(section.title) && (
                    <Badge
                      size="xs"
                      variant={section.pages.some((p) => p.id === activeId) ? 'filled' : 'default'}
                    >
                      {section.pages.length}
                    </Badge>
                  )}
                </Group>
              </UnstyledButton>
              <Collapse in={expanded.has(section.title)}>
                {section.pages.map((p) => (
                  <NavLink
                    key={p.id}
                    label={p.label}
                    leftSection={
                      <ThemeIcon variant="light" color={p.color} size={28} radius="md">
                        <p.icon size={18} stroke={1.6} />
                      </ThemeIcon>
                    }
                    rightSection={
                      p.id === 'packages' && !!updates ? (
                        <Tooltip label={`${updates} package update${updates === 1 ? '' : 's'}`}>
                          <Badge size="sm" color="orange" circle={updates < 10}>
                            {updates}
                          </Badge>
                        </Tooltip>
                      ) : section.title !== t('Installer') ? (
                        <ActionIcon
                          component="span"
                          className={favorites.includes(p.id) ? undefined : 'fav-star'}
                          variant="transparent"
                          size="sm"
                          color={favorites.includes(p.id) ? 'yellow' : 'gray'}
                          aria-label={
                            favorites.includes(p.id) ? 'Remove from favorites' : 'Add to favorites'
                          }
                          onClick={(e: React.MouseEvent) => {
                            e.stopPropagation()
                            toggleFavorite(p.id)
                          }}
                        >
                          {favorites.includes(p.id) ? (
                            <IconStarFilled size={14} />
                          ) : (
                            <IconStar size={14} />
                          )}
                        </ActionIcon>
                      ) : undefined
                    }
                    className="nav-item"
                    color={p.color}
                    variant="light"
                    active={p.id === activeId}
                    onClick={() => open(p.id)}
                    style={{ borderRadius: 'var(--mantine-radius-md)' }}
                    mb={2}
                  />
                ))}
              </Collapse>
            </div>
          ))}
        </ScrollArea>
      </AppShell.Navbar>

      <AppShell.Main>
        {mounted.map((p) => (
          <div key={p.id} style={{ display: p.id === activeId ? undefined : 'none' }}>
            <Suspense fallback={loading}>
              <p.component />
            </Suspense>
          </div>
        ))}
      </AppShell.Main>
      <SudoPrompt />
      <UpdateNotifier />
      <CommandPalette
        opened={paletteOpened}
        items={ALL_PAGES}
        recent={recent}
        onClose={palette.close}
        onPick={open}
      />
    </AppShell>
  )
}
