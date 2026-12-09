<script setup lang="ts">
import { TabsContent, TabsIndicator, TabsList, TabsTrigger } from 'reka-ui';
import { expect } from 'storybook/test';

import preview from '#.storybook/preview';
import Tabs from './Tabs.vue';

const { Story } = preview.meta({ title: 'Tabs', component: Tabs });

const trigger =
  'bg-white px-5 h-[45px] flex-1 flex items-center justify-center text-[15px] leading-none text-mauve11 select-none hover:text-violet11 focus-visible:shadow-[0_0_0_2px] data-[state=active]:text-violet11 outline-none cursor-default';
const content =
  'grow p-5 bg-white rounded-b-md outline-none focus:shadow-[0_0_0_2px] focus:shadow-black';
</script>

<template>
  <!-- The children of `<Story>` are forwarded to the default slot of the meta component. -->
  <Story name="Account" :args="{ defaultValue: 'tab1' }">
    <TabsList
      class="shrink-0 flex border-b border-mauve6 relative"
      v-bind="{ 'aria-label': 'Manage your account' }"
    >
      <TabsIndicator
        class="absolute bg-violet11 left-0 h-[2px] bottom-0 w-[--reka-tabs-indicator-size] translate-x-[--reka-tabs-indicator-position] rounded-full transition-[width,transform] duration-300"
      />
      <TabsTrigger :class="[trigger, 'rounded-tl-md']" value="tab1">Account</TabsTrigger>
      <TabsTrigger :class="[trigger, 'rounded-tr-md']" value="tab2">Password</TabsTrigger>
    </TabsList>
    <TabsContent :class="content" value="tab1">
      <p class="mb-5 text-mauve11 text-[15px] leading-normal">
        Make changes to your account here. Click save when you're done.
      </p>
      <fieldset class="mb-[15px] w-full flex flex-col justify-start">
        <label class="text-[13px] leading-none mb-2.5 text-violet12 block" for="name">Name</label>
        <input
          id="name"
          class="grow shrink-0 rounded px-2.5 text-[15px] leading-none text-violet11 shadow-[0_0_0_1px] shadow-violet7 h-[35px] focus:shadow-[0_0_0_2px] focus:shadow-violet8 outline-none"
          value="Pedro Duarte"
        />
      </fieldset>
    </TabsContent>
    <TabsContent :class="content" value="tab2">
      <p class="mb-5 text-mauve11 text-[15px] leading-normal">
        Change your password here. After saving, you'll be logged out.
      </p>
      <fieldset class="mb-[15px] w-full flex flex-col justify-start">
        <label class="text-[13px] leading-none mb-2.5 text-violet12 block" for="currentPassword">
          Current password
        </label>
        <input
          id="currentPassword"
          type="password"
          class="grow shrink-0 rounded px-2.5 text-[15px] leading-none text-violet11 shadow-[0_0_0_1px] shadow-violet7 h-[35px] focus:shadow-[0_0_0_2px] focus:shadow-violet8 outline-none"
        />
      </fieldset>
    </TabsContent>
  </Story>

  <!-- Inherits the slot content of "Account" and opens the second tab. -->
  <Story
    name="Password"
    extend="Account"
    :args="{ defaultValue: 'tab2' }"
    :play="
      async ({ canvas }) => {
        await expect(canvas.getByRole('tab', { name: 'Password' })).toHaveAttribute(
          'aria-selected',
          'true'
        );
      }
    "
  />
</template>
