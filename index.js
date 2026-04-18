const { Client, GatewayIntentBits, SlashCommandBuilder, REST, Routes, 
        EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const axios = require('axios');

const TOKEN = "MTQ5NDg1MjIyMTc1MjMxNjAxNA.GRdhi_.ZXuSEFeIJpPOjujLfOABjzkF1CFYhViI0L4Oxg";      // ← Replace with your real Bot Token
const CLIENT_ID = "4018486993910840928";      // ← Replace with your Application ID

const GAME_NAME = "🔓Fame";
const PLACE_ID = "121157515767845";

const client = new Client({ intents: [GatewayIntentBits.Guilds] });

client.once('ready', async () => {
    console.log(`✅ Bot is online as ${client.user.tag}`);

    const commands = [
        new SlashCommandBuilder()
            .setName('snipe')
            .setDescription(`Snipe a player in ${GAME_NAME}`)
            .addStringOption(option =>
                option.setName('target')
                    .setDescription('Roblox Username or User ID')
                    .setRequired(true))
    ];

    const rest = new REST({ version: '10' }).setToken(TOKEN);
    await rest.put(Routes.applicationCommands(CLIENT_ID), { body: commands });
    console.log('✅ /snipe command registered! Ready to use.');
});

async function getUserInfo(target) {
    let userId = /^\d+$/.test(target) ? parseInt(target) : null;
    let username = target;
    let displayName = target;

    if (!userId) {
        try {
            const res = await axios.post('https://users.roblox.com/v1/usernames/users', {
                usernames: [target],
                excludeBannedUsers: false
            });
            if (res.data.data && res.data.data.length > 0) {
                userId = res.data.data[0].id;
                username = res.data.data[0].name || target;
            } else {
                return null;
            }
        } catch (e) {
            return null;
        }
    }

    try {
        const res = await axios.get(`https://users.roblox.com/v1/users/${userId}`);
        displayName = res.data.displayName || res.data.name;
        username = res.data.name;
    } catch {}

    return { userId, username, displayName };
}

async function getThumbnail(userId) {
    try {
        const res = await axios.get(`https://thumbnails.roblox.com/v1/users/avatar-headshot?userIds=${userId}&size=150x150&format=Png`);
        return res.data.data[0]?.imageUrl;
    } catch {
        return null;
    }
}

client.on('interactionCreate', async interaction => {
    if (!interaction.isChatInputCommand() || interaction.commandName !== 'snipe') return;

    const targetInput = interaction.options.getString('target').trim();
    await interaction.reply(`🔍 Searching for **${targetInput}** in **${GAME_NAME}**...`);

    const userInfo = await getUserInfo(targetInput);
    if (!userInfo || !userInfo.userId) {
        return interaction.editReply(`❌ Could not find user: **${targetInput}**`);
    }

    const { userId, username, displayName } = userInfo;
    const avatarUrl = await getThumbnail(userId);

    let cursor = null;
    let searched = 0;
    let found = false;

    while (!found) {
        let url = `https://games.roblox.com/v1/games/${PLACE_ID}/servers/Public?limit=100`;
        if (cursor) url += `&cursor=${cursor}`;

        try {
            const res = await axios.get(url);
            const servers = res.data.data || [];

            for (const server of servers) {
                const jobId = server.id;
                const tokens = server.playerTokens || [];

                for (const token of tokens) {
                    try {
                        const thumbRes = await axios.get(
                            `https://thumbnails.roblox.com/v1/users/avatar-headshot?userIds=${token}&size=48x48&format=Png`
                        );
                        if (thumbRes.data.data[0]?.imageUrl === avatarUrl) {
                            const joinLink = `https://www.roblox.com/games/${PLACE_ID}/${jobId}`;

                            const embed = new EmbedBuilder()
                                .setColor(0x00ff88)
                                .setTitle(`✅ Player Found in ${GAME_NAME}!`)
                                .setDescription(`**${displayName}**`)
                                .setThumbnail(avatarUrl)
                                .addFields(
                                    { name: "Username", value: username, inline: true },
                                    { name: "User ID", value: userId.toString(), inline: true },
                                    { name: "Servers Checked", value: `${searched + 1}`, inline: true }
                                )
                                .setTimestamp()
                                .setFooter({ text: "Bloxora" });

                            const joinButton = new ButtonBuilder()
                                .setLabel(`Join ${displayName}`)
                                .setStyle(ButtonStyle.Link)
                                .setURL(joinLink)
                                .setEmoji('🚀');

                            const row = new ActionRowBuilder().addComponents(joinButton);

                            await interaction.editReply({
                                content: null,
                                embeds: [embed],
                                components: [row]
                            });

                            found = true;
                            return;
                        }
                    } catch {}
                }

                searched++;
                if (searched % 20 === 0) {
                    await interaction.editReply(`🔍 Still searching... (${searched} servers checked)`);
                }
            }

            cursor = res.data.nextPageCursor;
            if (!cursor) break;

            await new Promise(r => setTimeout(r, 1300));

        } catch (error) {
            await new Promise(r => setTimeout(r, 5000));
        }
    }

    if (!found) {
        const failEmbed = new EmbedBuilder()
            .setColor(0xff5555)
            .setTitle("❌ Player Not Found")
            .setDescription(`**${displayName}** was not found in any public server.`)
            .setFooter({ text: "They may be offline or in a private server." });

        await interaction.editReply({ embeds: [failEmbed], content: null });
    }
});

client.login(TOKEN);