import { useState } from 'react'
import { t } from './i18n'
import { Group, Kbd, Modal, Stack, Text, TextInput, ThemeIcon, UnstyledButton } from '@mantine/core'
import { IconSearch, type Icon } from '@tabler/icons-react'

export interface PaletteItem {
  id: string
  label: string
  section: string
  icon: Icon
  color: string
}

interface Props {
  opened: boolean
  items: PaletteItem[]
  /** Recently opened page ids, listed first when nothing is typed */
  recent?: string[]
  onClose: () => void
  onPick: (id: string) => void
}

/** Every word of the query must start a word in the label or section ("num conv", "wh"). */
function matches(item: PaletteItem, query: string): boolean {
  const words = `${item.label} ${item.section}`.toLowerCase().split(/[\s-]+/)
  return query
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((q) => words.some((w) => w.startsWith(q)) || item.label.toLowerCase().includes(q))
}

/** Ctrl+K page switcher: type to filter, arrows to move, Enter to open. */
export default function CommandPalette({
  opened,
  items,
  recent = [],
  onClose,
  onPick
}: Props): React.JSX.Element {
  const [query, setQuery] = useState('')
  const [index, setIndex] = useState(0)
  const rank = (i: PaletteItem): number => {
    const r = recent.indexOf(i.id)
    return r < 0 ? recent.length : r
  }
  const found = items
    .filter((i) => matches(i, query))
    .sort((a, b) => (query ? 0 : rank(a) - rank(b)))
  const current = Math.min(index, found.length - 1)

  const pick = (id: string): void => {
    onPick(id)
    close()
  }
  const close = (): void => {
    onClose()
    setQuery('')
    setIndex(0)
  }

  return (
    <Modal
      opened={opened}
      onClose={close}
      withCloseButton={false}
      padding="xs"
      size="md"
      yOffset="12vh"
    >
      <TextInput
        data-autofocus
        placeholder={t('Go to page…')}
        leftSection={<IconSearch size={16} />}
        rightSection={<Kbd size="xs">Esc</Kbd>}
        rightSectionWidth={44}
        value={query}
        onChange={(e) => {
          setQuery(e.currentTarget.value)
          setIndex(0)
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault()
            const step = e.key === 'ArrowDown' ? 1 : -1
            setIndex((current + step + found.length) % Math.max(found.length, 1))
          } else if (e.key === 'Enter' && found[current]) {
            pick(found[current].id)
          }
        }}
      />
      <Stack gap={2} mt="xs">
        {found.map((item, i) => (
          <UnstyledButton
            key={item.id}
            onClick={() => pick(item.id)}
            onMouseEnter={() => setIndex(i)}
            p={6}
            style={{
              borderRadius: 'var(--mantine-radius-md)',
              background: i === current ? `var(--mantine-color-${item.color}-light)` : undefined
            }}
          >
            <Group gap="sm" wrap="nowrap">
              <ThemeIcon variant="light" color={item.color} size={28} radius="md">
                <item.icon size={18} stroke={1.6} />
              </ThemeIcon>
              <Text size="sm" style={{ flex: 1 }}>
                {item.label}
              </Text>
              <Text size="xs" c="dimmed">
                {!query && recent.includes(item.id) ? 'recent' : item.section}
              </Text>
            </Group>
          </UnstyledButton>
        ))}
        {found.length === 0 && (
          <Text size="sm" c="dimmed" p="sm">
            {t('Nothing found')}
          </Text>
        )}
      </Stack>
    </Modal>
  )
}
