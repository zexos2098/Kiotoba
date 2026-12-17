import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';

const actions = {
  hug: ['hugged', 'hug'], cuddle: ['cuddled', 'cuddle'], poke: ['poked', 'poke'],
  pat: ['patted', 'pat'], wave: ['waved at', 'wave'], highfive: ['high-fived', 'highfive'],
  boop: ['booped', 'boop'], handhold: ['held hands with', 'handhold'],
};

export default {
  data: new SlashCommandBuilder().setName('action').setDescription('Send a friendly anime-style interaction.')
    .addStringOption(o => o.setName('type').setDescription('Choose an action').setRequired(true)
      .addChoices(...Object.keys(actions).map(k => ({ name: k === 'highfive' ? 'high-five' : k, value: k }))))
    .addUserOption(o => o.setName('user').setDescription('Who receives the action?').setRequired(true)),
  category: 'Fun',
  async execute(interaction) {
    const type = interaction.options.getString('type', true);
    const target = interaction.options.getUser('user', true);
    if (target.id === interaction.user.id || target.bot) {
      return interaction.reply({ content: 'Choose another person for this action!', ephemeral: true });
    }
    await interaction.deferReply();
    let result;
    try {
      const res = await fetch(`https://nekos.best/api/v2/${actions[type][1]}`, { signal: AbortSignal.timeout(8000) });
      if (res.ok) result = (await res.json())?.results?.[0];
    } catch {}
    const embed = new EmbedBuilder().setColor(0x8B5CF6)
      .setDescription(`**${interaction.user.username}** ${actions[type][0]} **${target.username}**!`)
      .setTimestamp();
    if (result?.url) embed.setImage(result.url);
    if (result?.anime_name) embed.setFooter({ text: `Anime: ${result.anime_name}` });
    else if (!result?.url) embed.setFooter({ text: 'Kiotoba • Friendly actions' });
    return interaction.editReply({ content: `${target}`, embeds: [embed] });
  },
};