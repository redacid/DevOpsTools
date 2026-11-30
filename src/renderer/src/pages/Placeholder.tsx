import { Center, Stack, Text, Title } from '@mantine/core'

export default function Placeholder({ title }: { title: string }): React.JSX.Element {
  return (
    <Center h="60vh">
      <Stack align="center" gap={4}>
        <Title order={3}>{title}</Title>
        <Text c="dimmed">Not ported yet</Text>
      </Stack>
    </Center>
  )
}
