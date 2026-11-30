import { lazy, Suspense, useEffect, useState, type ComponentType } from 'react'
import {
  AppShell,
  Badge,
  Burger,
  Center,
  Group,
  Loader,
  NavLink,
  ScrollArea,
  Text,
  ThemeIcon,
  Title,
  Tooltip
} from '@mantine/core'
import { useDisclosure } from '@mantine/hooks'
import {
  IconAntenna,
  IconBinary,
  IconColorPicker,
  IconCpu,
  IconFileCode,
  IconPackage,
  IconListDetails,
  IconNetwork,
  IconRegex,
  IconSettings,
  IconTransform,
  IconWorldSearch,
  type Icon
} from '@tabler/icons-react'
import SystemInfoPage from './pages/SystemInfoPage'
import LogsPage from './pages/LogsPage'
import SettingsPage from './pages/SettingsPage'
import TasksPage from './pages/tasks/TasksPage'
import SudoPrompt from './SudoPrompt'
import { checkUpdates, useUpdateCount } from './updates'

// Tools are loaded on first open so their editors and parsers don't slow down startup.
const SubnetCalculatorPage = lazy(() => import('./pages/tools/SubnetCalculatorPage'))
const WhoisPage = lazy(() => import('./pages/tools/WhoisPage'))
const Base64Page = lazy(() => import('./pages/tools/Base64Page'))
const FormatConverterPage = lazy(() => import('./pages/tools/FormatConverterPage'))
const RegexTesterPage = lazy(() => import('./pages/tools/RegexTesterPage'))
const NumberBaseConverterPage = lazy(() => import('./pages/tools/NumberBaseConverterPage'))
const SpiralAntennaPage = lazy(() => import('./pages/tools/SpiralAntennaPage'))
const ColorPickerPage = lazy(() => import('./pages/tools/ColorPickerPage'))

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
    title: 'Installer',
    keepAlive: false,
    pages: [
      { id: 'packages', label: 'Packages', icon: IconPackage, component: TasksPage, color: 'blue' },
      {
        id: 'sysinfo',
        label: 'System information',
        icon: IconCpu,
        component: SystemInfoPage,
        color: 'cyan'
      },
      { id: 'logs', label: 'Logs', icon: IconListDetails, component: LogsPage, color: 'indigo' },
      {
        id: 'settings',
        label: 'Settings',
        icon: IconSettings,
        component: SettingsPage,
        color: 'gray'
      }
    ]
  },
  {
    title: 'Tools',
    keepAlive: true,
    pages: [
      {
        id: 'subnet',
        label: 'Subnet Calculator',
        icon: IconNetwork,
        component: SubnetCalculatorPage,
        color: 'teal'
      },
      {
        id: 'whois',
        label: 'WHOIS Lookup',
        icon: IconWorldSearch,
        component: WhoisPage,
        color: 'violet'
      },
      {
        id: 'base64',
        label: 'Base64 Tool',
        icon: IconTransform,
        component: Base64Page,
        color: 'orange'
      },
      {
        id: 'color',
        label: 'Color Picker',
        icon: IconColorPicker,
        component: ColorPickerPage,
        color: 'pink'
      },
      {
        id: 'converter',
        label: 'Format Converter',
        icon: IconFileCode,
        component: FormatConverterPage,
        color: 'yellow'
      },
      {
        id: 'regex',
        label: 'Regex Tester',
        icon: IconRegex,
        component: RegexTesterPage,
        color: 'grape'
      },
      {
        id: 'numbase',
        label: 'Number Base Converter',
        icon: IconBinary,
        component: NumberBaseConverterPage,
        color: 'lime'
      },
      {
        id: 'antenna',
        label: 'Spiral Antenna Calculator',
        icon: IconAntenna,
        component: SpiralAntennaPage,
        color: 'red'
      }
    ]
  }
]

const ALL_PAGES = SECTIONS.flatMap((s) => s.pages.map((p) => ({ ...p, keepAlive: s.keepAlive })))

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

  useEffect(() => {
    checkUpdates()
  }, [])
  const active = ALL_PAGES.find((p) => p.id === activeId) ?? ALL_PAGES[0]

  const open = (id: string): void => {
    setActiveId(id)
    if (ALL_PAGES.find((p) => p.id === id)?.keepAlive) {
      setOpened((o) => (o.includes(id) ? o : [...o, id]))
    }
  }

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
          <Title order={4}>DevOps Tools</Title>
          <ThemeIcon variant="light" color={active.color} size="md" radius="md">
            <active.icon size={16} stroke={1.6} />
          </ThemeIcon>
          <Text c="dimmed" size="sm" ml={-4}>
            {active.label}
          </Text>
        </Group>
      </AppShell.Header>

      <AppShell.Navbar p="xs">
        <ScrollArea>
          {SECTIONS.map((section) => (
            <div key={section.title}>
              <Text size="xs" fw={700} c="dimmed" tt="uppercase" px="sm" mt="sm" mb={4}>
                {section.title}
              </Text>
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
                    ) : undefined
                  }
                  color={p.color}
                  variant="light"
                  active={p.id === activeId}
                  onClick={() => open(p.id)}
                  style={{ borderRadius: 'var(--mantine-radius-md)' }}
                  mb={2}
                />
              ))}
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
    </AppShell>
  )
}
