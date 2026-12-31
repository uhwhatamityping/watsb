/* Story canon: dialogue, signs, lost villagers and the ending. */
window.WREN_DATA = window.WREN_DATA || {};
// ================= STORY (canon: one timeline, read by the game; one entry per level, in play order) =================
// Fifteen bells across three lands: five in Mossbell Meadow, five in the Saltglass Dunes, five in Frostvane Peaks.
// The fifth bell of each land is its great bell. The Hush nests in Frostvane Castle, guarded by its Warden.
const STORY = {
  blurb: "On a windless night the Hush rolled down from Frostvane Peaks and smothered every bell in the land. Without their morning chimes the paths between the Hollows are fading, and villagers caught out in the fog cannot find their way home. {hero}, the youngest lantern-keeper of Mossbell, sets out to ring all fifteen bells again, from the meadow to the castle, and to walk every lost traveller back to the safe road home.",
  meet: "Stay close behind my lantern, {name}. I'll walk you home to {home}.",
  stalker: "The Hushwraith has caught your scent! Keep moving, and stomp it to drive it back.",
  levels: [
    { // 0 · 1-1 Mossbell Meadow
      intro: [
        ['ondi', "{hero}! The meadow bells haven't rung in three days. My letters keep losing their way in the fog."],
        ['hero', "Then I'll ring them myself. My lantern still remembers the tune."],
        ['ondi', "Five bells hang between here and Belltower Hill. Gather the chime shards on the way: a bell can only ring once it has its voice back."],
        ['ondi', "And mind the thornbeetles. They've gone grumpy without the morning chime."]
      ],
      signs: [
        "Carved stone: \"Hop onto a thornbeetle's back. Never touch its brambles.\"",
        "A note pinned by Ondi: \"Red-cap mushrooms bounce you sky-high, right up through any stone block above them. The old bellringers hid silver notes up there.\"",
        "Lantern posts remember travellers. Touch one, and if you fall you'll wake up beside it.",
        "Scratched into the bark: \"The Hush came down from the north. From the Peaks.\""
      ],
      lore: "Mossbell Meadow was named for the first bell ever cast here, whose bronze was cooled in the millpond and hung with moss.",
      outro: [
        ['hero', "Listen! The first meadow bell is ringing again!"],
        ['ondi', "One bell back, four more in the meadow. I'll fly ahead with the post."]
      ]
    },
    { // 1 · 1-2 Bramblewick Woods
      intro: [
        ['ondi', "Bramblewick Woods. The second bell hangs where the oaks grow thickest."],
        ['hero', "The fog is thicker under the trees. I'll keep my lantern high."]
      ],
      signs: [
        "A woodcutter's note: \"Bees guard the clearings. They bob, they don't chase. Time your hop.\"",
        "Ondi's scrawl: \"Light every lantern post you pass. Falling is less frightening that way.\""
      ],
      lore: "Bramblewick's oaks were planted a bell's-length apart so the dawn chime could travel between them without fading.",
      outro: [
        ['hero', "Two bells! The woods are humming."],
        ['ondi', "The millponds are next. Don't fall in: my feathers are not built for rescues."]
      ]
    },
    { // 2 · 1-3 Millpond Steps
      intro: [
        ['ondi', "The old mill ledges stand over the ponds. Hop from one to the next."],
        ['hero', "And if I miss?"],
        ['ondi', "Then you'll be a very wet lantern-keeper."]
      ],
      signs: [
        "Painted on a mill wheel: \"The old ledges never budge. Land in the middle, not on the edge.\"",
        "A fisher's slate: \"The Hush crept through here at night, quiet as frost.\""
      ],
      lore: "The mill at Millpond Steps ground the valley's grain by day and kept the bell-ropes waxed by night.",
      outro: [
        ['hero', "Third bell! I can hear the frogs again."],
        ['ondi', "Thistle Ridge next. The beetles there are even grumpier."]
      ]
    },
    { // 3 · 1-4 Thistle Ridge
      intro: [
        ['ondi', "Thistle Ridge is steep and prickly. Watch the thorn patches."],
        ['hush', "...why ring them, little lantern? The meadow slept so peacefully."],
        ['hero', "It wasn't sleeping. It was smothered."]
      ],
      signs: [
        "Carved post: \"Thorn patches don't move. Jump them, don't walk them.\"",
        "Ondi's scrawl: \"Belltower Hill is just past the ridge. The great bell waits there.\""
      ],
      lore: "Shepherds once lit beacon thistles along the ridge to guide late travellers down to Belltower Hill.",
      outro: [
        ['hero', "Four bells! Only the great bell is left in the meadow."],
        ['ondi', "Up Belltower Hill, then. The red-caps will help you climb."]
      ]
    },
    { // 4 · 1-5 Belltower Hill
      intro: [
        ['ondi', "The great bell of Mossbell hangs at the top of this hill. Its voice reaches the whole meadow."],
        ['hero', "Then let's give it back its voice."]
      ],
      signs: [
        "A worn plaque: \"The great bell of Mossbell. Cast in the first winter, rung every dawn since.\"",
        "Ondi's scrawl: \"Past the hill, the road runs south to the Saltglass Dunes.\""
      ],
      lore: "The great bell of Mossbell has rung every dawn since the first winter, and it has never been rung in anger.",
      outro: [
        ['hero', "The great bell of Mossbell! The whole meadow is ringing!"],
        ['hush', "Enjoy your little song. The dunes are already mine."],
        ['ondi', "South to Saltglass, {hero}. Five more bells wait under the sand."]
      ]
    },
    { // 5 · 2-1 Saltglass Dunes
      intro: [
        ['ondi', "The dunes swallow sound even worse than the fog. Stay off the cracked sandstone. It won't hold you long."],
        ['hero', "Fire vents, glass spires and spiny skinks. Lovely."],
        ['hush', "...hush, little lantern. The world is calmer when it is silent."],
        ['hero', "That isn't your choice to make."]
      ],
      signs: [
        "Cracked sandstone crumbles a moment after you land on it. Keep moving!",
        "The vents breathe fire in a rhythm. Watch for the sparks, then run.",
        "A buried glass plaque: \"The bells were cast to wake the Hollows every dawn.\"",
        "Ondi's scrawl: \"Cinder wisps drift toward warmth, and your lantern counts as warmth.\""
      ],
      lore: "Saltglass was a shallow sea before the sands came; the dunes still hold the shapes of old waves and old roads.",
      outro: [
        ['hero', "The first Saltglass bell is singing!"],
        ['hush', "Six bells. It changes nothing. The Peaks are mine."],
        ['ondi', "Frostvane is where it nests, {hero}. But first, four more bells in the dunes."]
      ]
    },
    { // 6 · 2-2 Cinder Flats
      intro: [
        ['ondi', "Cinder Flats. The vents here take turns breathing fire. Count their rhythm."],
        ['hero', "Glow, wait, run. Got it."]
      ],
      signs: [
        "Scorched sign: \"When a vent glows orange, it is about to blow.\"",
        "A glass shard with writing on it: \"Each bell was tuned to its own note. Together they sing the dawn song.\""
      ],
      lore: "Cinder Flats was once the glassmakers' quarter, where sand was melted into bells, windows and lantern panes.",
      outro: [
        ['hero', "Seventh bell! The sand is shimmering with sound."],
        ['ondi', "Mirage Canyon next. Don't trust your eyes there, trust your feet."]
      ]
    },
    { // 7 · 2-3 Mirage Canyon
      intro: [
        ['ondi', "The canyon climbs in stone steps. Take them one ledge at a time."],
        ['hush', "So much noise. Doesn't it tire you?"],
        ['hero', "Not even a little."]
      ],
      signs: [
        "Stone steps are cut into the canyon walls. Hop up them to the high road.",
        "Ondi's scrawl: \"Halfway through the dunes already. I'm telling everyone at the post office.\""
      ],
      lore: "Travellers carved resting steps into Mirage Canyon so no keeper would have to trust a mirage for footing.",
      outro: [
        ['hero', "Eighth bell!"],
        ['ondi', "The Glasswind Spires are ahead. Hold on to your hood."]
      ]
    },
    { // 8 · 2-4 Glasswind Spires
      intro: [
        ['ondi', "The spires sing in the wind, but their bell is still silent."],
        ['hero', "Not for long."]
      ],
      signs: [
        "Etched in glass: \"Skinks turn at every edge. Jump when they turn away.\"",
        "A traveller's note: \"The Sunken Belfry lies past the spires, half buried in sand.\""
      ],
      lore: "The Glasswind Spires hum a different note in every wind; the bellringers tuned their bells to match the spires.",
      outro: [
        ['hero', "Nine bells!"],
        ['hush', "You will never reach the Peaks, little lantern."],
        ['ondi', "One more in the dunes: the Sunken Belfry."]
      ]
    },
    { // 9 · 2-5 The Sunken Belfry
      intro: [
        ['ondi', "The great bell of Saltglass sank into the sand long ago. Its tower still stands."],
        ['hero', "Then I'll ring it from the top."]
      ],
      signs: [
        "A half-buried door: \"This belfry was built when the dunes were still a sea.\"",
        "Ondi's scrawl: \"After this, north to Frostvane. Pack your warmest socks.\""
      ],
      lore: "When the dunes swallowed the Sunken Belfry, the bellringers swore its bell would still be heard over the sand.",
      outro: [
        ['hero', "The great bell of Saltglass! Ten bells ringing!"],
        ['hush', "Come to the Peaks, then. My Warden is waiting."],
        ['ondi', "Frostvane it is. Wrap up warm, {hero}."]
      ]
    },
    { // 10 · 3-1 Frostvane Foothills
      intro: [
        ['ondi', "The ice is slick up here. Start your jumps early and stop gently."],
        ['hero', "The fog is so thick I can hardly hear my own footsteps."]
      ],
      signs: [
        "On ice you slide farther than you think.",
        "A frozen letter in Ondi's handwriting: \"If you are reading this, I am very proud of you.\""
      ],
      lore: "Frostvane Foothills were the summer pastures of the bellringers, who brought their lanterns up before the first snow.",
      outro: [
        ['hero', "The first Frostvane bell! It sounds like cracking ice."],
        ['ondi', "Four more to the castle. The gorge comes next."]
      ]
    },
    { // 11 · 3-2 Icefall Gorge
      intro: [
        ['ondi', "Icicles drop when they feel footsteps below. Don't linger under them."],
        ['hero', "I'll keep moving, then."]
      ],
      signs: [
        "Scratched in the ice: \"Frost walkers are slow, but their spikes are not. Land on their heads.\"",
        "A shepherd's sign: \"Bats sleep in the gorge by day and swoop at lanterns by night.\""
      ],
      lore: "Icefall Gorge is said to have been carved by the first ringing of the Frostvane bells, splitting the glacier in two.",
      outro: [
        ['hero', "Twelve bells!"],
        ['ondi', "The Aurora Steps are next. Look up when you get there."]
      ]
    },
    { // 12 · 3-3 Aurora Steps
      intro: [
        ['ondi', "The sky lights dance over the steps. Even the Hush can't smother them."],
        ['hush', "Those lights will fade. Everything fades into quiet."],
        ['hero', "Not while I carry this lantern."]
      ],
      signs: [
        "Carved stair: \"Ledges climb the cliff like a staircase. One hop at a time.\"",
        "An old bellringer's verse: \"Fifteen bells across three lands, one dawn song from all their hands.\""
      ],
      lore: "The Aurora Steps were cut as a stair for the dawn song, each ledge placed to face the northern lights.",
      outro: [
        ['hero', "Thirteen bells!"],
        ['ondi', "Rimewind Pass is the last road before the castle."]
      ]
    },
    { // 13 · 3-4 Rimewind Pass
      intro: [
        ['ondi', "The wind bites in the pass, {hero}. Every step counts."],
        ['hero', "I can see the castle from here."]
      ],
      signs: [
        "A frozen banner: \"Frostvane Castle lies beyond. Turn back, travellers.\"",
        "Ondi's scrawl: \"Fourteen bells behind you soon. Then only the castle bell.\""
      ],
      lore: "Rimewind Pass was the last toll road to Frostvane Castle, and its bell-post once charged travellers a single story.",
      outro: [
        ['hero', "Fourteen bells! Only the castle bell is left."],
        ['ondi', "Then on to Frostvane Castle. I'll be right behind you."]
      ]
    },
    { // 14 · 3-5 Frostvane Castle
      intro: [
        ['ondi', "This is the castle, {hero}. The Hush nests in its tower."],
        ['hero', "The air is so still. Not a single echo."],
        ['ondi', "Watch the frozen ledges, and the icicles over the gate."]
      ],
      signs: [
        "The castle walls are slick with rime. Keep your speed down near the edges.",
        "Ondi's scrawl: \"The Warden was a bell guard once, before the Hush crept into its armour.\"",
        "The castle gate stands open. Something heavy is breathing inside.",
        "The last lantern post before the gate. Light it!"
      ],
      boss: [
        ['hush', "You rang my quiet away fourteen times, little lantern. My Warden will keep the last bell still."],
        ['hero', "Then I'll ring it loud enough for all fifteen."],
        ['ondi', "Jump on its iron helmet, {hero}! And leap over the fog waves when it lands!"]
      ],
      lore: "Frostvane Castle was raised to guard the last bell; its Warden swore to keep it silent if the dawn ever failed.",
      outro: [
        ['hush', "...so loud... so bright..."],
        ['hero', "The fog is lifting. Ring, old bell!"]
      ]
    },
    { // 15 · Cloudloft Ruins (bonus)
      intro: [
        ['ondi', "Above the clouds hangs one more bell nobody has heard in a hundred years."],
        ['ondi', "Ride the warm updrafts, {hero}, and watch out for the gale sprites."],
        ['hero', "Up we go!"]
      ],
      signs: [
        "Warm air rises here. Step into the shimmer and let it lift you.",
        "Gale sprites blow careless travellers right off the edge. Keep your distance."
      ],
      lore: "Cloudloft was the bellringers' sky sanctuary, where the final bell was tuned to the wind above the clouds.",
      outro: [
        ['hero', "The sky bell! It sounds like the whole sky is laughing."],
        ['ondi', "Now that's a letter worth delivering."]
      ]
    }
  ],
  // one lost villager per level (same order as levels): name, home, what they say on meeting {hero},
  // their thanks at the safe road home after the bell rings, and {hero}'s goodbye
  lost: [
    ['Pip', 'Fernhollow', "The fog ate the path home! Can I walk behind your lantern?", "There's the safe road to Fernhollow! I can see Mum's window light. Thank you, {hero}!", "Straight home, Pip. And stay out of the fog!"],
    ['Old Hesk', 'Bramblewick Hollow', "Forty years I've cut wood here, and today I can't find my own front door.", "That's the safe road to Bramblewick Hollow, sure as oak. My thanks, young lantern-keeper.", "Mind the bees on the way, Hesk."],
    ['Nell', 'Millbrook', "I came to fetch flour and lost the mill in the fog. Can I follow you?", "The safe road to Millbrook! Dad will have the kettle on. Thank you!", "Tell him the bells are coming back."],
    ['Rook', 'Thistledown', "My sheep went quiet, and so did the path. Which way is Thistledown?", "Thistledown's safe road, right where it should be. The flock will be glad.", "Keep them close till the fog lifts, Rook."],
    ['Auntie Marrow', 'Belltower village', "I rang that great bell every morning for thirty years. Then the fog came and I got lost on my own hill.", "The safe road down to Belltower village. Listen to my old bell sing! Bless you, {hero}.", "It missed you too, Auntie Marrow."],
    ['Juno', 'Saltglass Rest', "My camel walked home without me! The sand keeps hiding the trail.", "The safe road to Saltglass Rest! I'll have words with that camel. Thank you!", "Go easy on him, Juno."],
    ['Kettle', 'Cinderwell', "I'm a tinker, not a firewalker! Get me past these vents, please.", "Cinderwell's safe road, and not a single scorch on my pots. You're a marvel.", "Keep your pots, Kettle. I'll keep the lantern."],
    ['Sefa', 'the Mirage Wells', "Every path I take turns out to be a mirage. Are you real?", "The safe road to the Mirage Wells, and it's real this time! Thank you!", "Real as the bells, Sefa."],
    ['Tobin', 'Glasswind', "The spires sing so loud in the wind that I couldn't hear the way home.", "Glasswind's safe road! I'll blow you a little glass bell to say thank you.", "I'd like that, Tobin."],
    ['Old Oasa', 'Belfry Sands', "I came to sit by the sunken belfry and the sand swallowed my path.", "The safe road to Belfry Sands. The tower will ring for me tonight. Thank you, child.", "Safe home, Old Oasa."],
    ['Mika', 'Pinehearth', "I chased a goat up the foothills, and now the goat is lost AND me.", "Pinehearth's safe road! And look, the goat found it first. Thank you!", "Hold on to that goat, Mika."],
    ['Bram', 'Gorgeholm', "I was cutting ice when the fog froze the whole gorge silent.", "The safe road to Gorgeholm! My hands are frozen but my heart's warm. Thanks!", "Warm up by the fire, Bram."],
    ['Lio', 'Aurora Rest', "I climbed up to watch the sky lights and couldn't find the steps back down.", "There's the safe road to Aurora Rest! I'll name a star after you, {hero}.", "Make it a bright one, Lio."],
    ['Warden Wenna', 'Rimegate', "I guard this pass, and I got lost in it. Don't tell anyone.", "The safe road to Rimegate. Your secret, my secret. Thank you, lantern-keeper.", "Not a word, Warden."],
    ['Bellamy', 'Frostvane village', "I cooked for the castle until the Hush moved in. I've been hiding in the pantry for weeks!", "The safe road down to Frostvane village, and the fog is gone! Thank you, {hero}, thank you!", "Go home, Bellamy. It's over."],
    ['Skye', 'Cloudloft', "My kite pulled me above the clouds and I can't find the way back down.", "The safe road home from Cloudloft! I'll fly a kite in your honour.", "Fly it high, Skye."]
  ],
  // the ending, after the castle bell and Bellamy's road home: one page per array, {gib} is scrambled glyphs
  ending: [
    ["You. The player.", "You have saved multiple lives."],
    ["Maybe, we should tell them?", "No.", "We should keep it a secret that {gib}."],
    ["Before all of this began, there was life, there was happiness,", "All you could need to survive."],
    ["But then, a meteor hit the Planet {gib}.", "The player doesn't know."]
  ]
};
const SPEAKER = { ondi: ['Old Ondi', 'pr_ondi'], hush: ['The Hush', 'pr_hush'] };
window.WREN_DATA.STORY = STORY;
window.WREN_DATA.SPEAKER = SPEAKER;
