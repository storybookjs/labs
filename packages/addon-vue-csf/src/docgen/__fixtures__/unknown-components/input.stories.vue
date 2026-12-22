<script setup lang="ts">
import preview from '#.storybook/preview';
import * as Icons from './icons.ts';
import KnownCard from './KnownCard.vue';

/** A card, in stories that use components the file does not import. */
const { Story } = preview.meta({
  title: 'Fixtures/Unknown components',
  component: KnownCard,
});
</script>

<template>
  <!-- No warning: the components of Vue need no import. -->
  <Story name="Built-in" as-child>
    <Transition>
      <KeepAlive><component :is="KnownCard" /></KeepAlive>
    </Transition>
    <Teleport to="body">
      <Suspense>
        <KnownCard />
      </Suspense>
    </Teleport>
    <transition-group /><TransitionGroup /><keep-alive />
  </Story>

  <!-- No warning: the namespace is imported. -->
  <Story name="Namespace" as-child>
    <Icons.Thing />
  </Story>

  <Story name="One missing" as-child>
    <MissingCard />
  </Story>

  <Story name="Two missing" as-child>
    <MissingCard />
    <OtherCard />
  </Story>

  <!-- A warning for the component, and one for the props not named `{ args }`. -->
  <Story name="In a template">
    <template #template="props"><GlobalCard :x="props.args" /></template>
  </Story>
</template>
