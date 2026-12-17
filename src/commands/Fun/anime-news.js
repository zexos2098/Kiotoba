import { SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits } from 'discord.js';

const MIN = 30 * 60 * 1000;
const MAX = 7 * 24 * 60 * 60 * 1000;
const parseInterval = value => {
  const match = /^([1-9]\\d*)(m|h|d)$/.exec(value.trim().toLowerCase());
  if (!match) return null;
  const amount = Number(match[1]);
  const ms = amount * ({ m: 60000, h: 3600000, d: 86400000 }[match[2]]);
  return Number.isSafeInteger(ms) && ms >= MIN && ms <= MAX ? { ms, label: `${amount}${match[2]}` } : null;
};

async function sendUpdate(client, channelId) {
  const channel = await client.channels.fetch(channelId).catch(() => null);
  if (!channel?.isTextBased() || !channel.send) throw new Error('The configured channel is unavailable.');
  const response = await fetch('https://api.jikan.moe/v4/seasons/now?limit=25', { signal: AbortSignal.timeout(10000) });
  if (!response.ok) throw new Error(`Jikan API returned HTTP ${response.status}`);
  const entries = (await response.json())?.data ?? [];
  if (!entries.length) throw new Error('No seasonal anime entries were returned.');
  const anime = entries[Math.floor(Math.random() * entries.length)];
  const synopsis = anime.synopsis?.trim() || 'No synopsis is available.';
  const embed = new EmbedBuilder().setColor(0x8B5CF6)
    .setTitle((anime.title_english || anime.title || 'Seasonal anime update').slice(0, 256))
    .setURL(anime.url).setDescription(synopsis.slice(0, 900))
    .addFields(
      { name: '⭐ Score', value: anime.score == null ? 'N/A' : String(anime.score), inline: true },
      { name: '📺 Episodes', value: anime.episodes == null ? 'Ongoing / TBA' : String(anime.episodes), inline: true },
      { name: '📡 Status', value: anime.status || 'Unknown', inline: true },
    ).setFooter({ text: 'Kiotoba Anime Updates • Jikan / MyAnimeList data' }).setTimestamp();
  const image = anime.images?.jpg?.large_image_url || anime.images?.jpg?.image_url;
  if (image) embed.setThumbnail(image);
  await channel.send({ embeds: [embed] });
}

export default {
  data: new SlashCommandBuilder().setName('anime-news').setDescription('Manage scheduled seasonal anime updates.')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addSubcommand(s => s.setName('start').setDescription('Start updates in this channel.')
      .addStringOption(o => o.setName('interval').setDescription('30m to 7d, e.g. 30m, 2h, 1d').setRequired(true)))
    .addSubcommand(s => s.setName('stop').setDescription('Stop this server’s anime update schedule.'))
    .addSubcommand(s => s.setName('status').setDescription('Check this server’s anime update schedule.')),
  category: 'Fun',
  async execute(interaction, config, client) {
    const sub = interaction.options.getSubcommand();
    if (!client.animeNewsSchedules) client.animeNewsSchedules = new Map();
    const guildId = interaction.guildId;
    const current = client.animeNewsSchedules.get(guildId);
    if (sub === 'start') {
      const interval = parseInterval(interaction.options.getString('interval', true));
      if (!interval) return interaction.reply({ content: 'Use an interval from 30 minutes to 7 days (examples: `30m`, `2h`, `1d`).', ephemeral: true });
      if (current) return interaction.reply({ content: 'A schedule is already active. Use `/anime-news stop` first.', ephemeral: true });
      await interaction.deferReply({ ephemeral: true });
      try { await sendUpdate(client, interaction.channelId); }
      catch (error) { return interaction.editReply(`Could not post the first update: ${error.message}`); }
      const timer = setInterval(() => sendUpdate(client, interaction.channelId)
        .catch(error => console.error(`[Anime News] Guild ${guildId}:`, error)), interval.ms);
      timer.unref?.();
      client.animeNewsSchedules.set(guildId, { timer, channelId: interaction.channelId, interval: interval.label });
      return interaction.editReply(`Anime updates are scheduled every **${interval.label}** in <#${interaction.channelId}>. Use `/anime-news stop` to stop them.`);
    }
    if (sub === 'stop') {
      if (!current) return interaction.reply({ content: 'No anime update schedule is active in this server.', ephemeral: true });
      clearInterval(current.timer);
      client.animeNewsSchedules.delete(guildId);
      return interaction.reply({ content: 'Anime updates stopped.', ephemeral: true });
    }
    if (!current) return interaction.reply({ content: 'No anime update schedule is active in this server.', ephemeral: true });
    return interaction.reply({ content: `Updates run every **${current.interval}** in <#${current.channelId}>. Schedules reset when the bot restarts.`, ephemeral: true });
  },
};