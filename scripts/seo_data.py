"""All SEO text for ChaNaKu lives here: titles, descriptions, how-to steps and FAQs.

Edit this file, then run:  python3 scripts/seo.py apply
(see README.md, "SEO" section). Never edit the <!-- seo:... --> blocks inside the HTML
files by hand: the next `apply` overwrites them.
"""

SITE = "https://chanaku.pages.dev"
NAME = "ChaNaKu"
SOCIALS = [
    "https://www.youtube.com/@TX9_Pubg",
    "https://facebook.com/TX9Pubg",
    "https://www.tiktok.com/@tx9_pubg",
    "https://discord.gg/YQV8Z6bmq6",
    "https://t.me/TX9_Pubg",
]

# Pages that must never be indexed (their <head> gets robots noindex, no canonical / social tags).
NOINDEX = [
    "login.html", "admin.html", "404.html",
    "tools/giveaway-create.html", "tools/giveaway-entry.html", "tools/giveaway-live.html",
    "tools/giveaway-login.html", "tools/giveaway-manage.html",
    "gazta-live.html",
]

# ---------------------------------------------------------------------------------------------
# Static pages
# ---------------------------------------------------------------------------------------------
PAGES = {
    "/": dict(
        file="index.html", kind="home",
        title="ChaNaKu: Free Online Tools and Browser Games, No Sign-up",
        desc="Free online tools for creators and gamers: word counter, password generator, giveaway picker, image compressor, YouTube helpers and browser games. No sign-up.",
        og_title="Free online tools and browser games",
        og_sub="Word counter, password generator, giveaway picker, image tools and games. No sign-up.",
        og_tag="ChaNaKu",
    ),
    "/tools": dict(
        file="tools.html", kind="hub", crumb="Tools",
        title="Free Online Tools for Creators and Developers | ChaNaKu",
        desc="Every free ChaNaKu tool in one place: word counter, case converter, password generator, JSON formatter, Base64, image compressor, AI image and video makers.",
        og_title="All free online tools",
        og_sub="Text, security, creator, image and developer tools that run in your browser.",
        og_tag="Tools",
    ),
    "/games": dict(
        file="games.html", kind="hub", crumb="Games",
        title="Free Browser Games: Snake, 2048, Cricket and More | ChaNaKu",
        desc="Play free browser games with no download or sign-up: Snake, 2048, Memory match, Tic-tac-toe and a full cricket game. Your scores stay on your device.",
        og_title="Free browser games",
        og_sub="Snake, 2048, Memory match, Tic-tac-toe and Cricket. No download, no sign-up.",
        og_tag="Games",
    ),
    "/about": dict(
        file="about.html", kind="about", crumb="About",
        title="About ChaNaKu: Free Browser Tools for Creators and Gamers",
        desc="ChaNaKu is a small set of free tools and games for creators and gamers, made alongside the TX9 PUBG channel. See what stays private and how to get in touch.",
        og_title="About ChaNaKu",
        og_sub="Free browser tools and games for creators and gamers, made alongside the TX9 PUBG channel.",
        og_tag="About",
    ),
    "/socials": dict(
        file="socials.html", kind="page", crumb="Socials",
        title="ChaNaKu Socials: YouTube, Facebook, TikTok, Discord, Telegram",
        desc="Follow TX9 and ChaNaKu on YouTube, Facebook, TikTok, Discord and Telegram for PUBG videos, streams, community chat and news about new tools and games.",
        og_title="Follow ChaNaKu and TX9",
        og_sub="YouTube, Facebook, TikTok, Discord and Telegram.",
        og_tag="Community",
    ),
    "/partners": dict(
        file="partners.html", kind="page", crumb="Partners",
        title="Partners: Micro-task and Rewards Sites I Use | ChaNaKu",
        desc="Referral links for micro-task and rewards sites such as SproutGigs, Aviso, Freecash, TimeBucks and WMRFast, with plain notes on how they work and what to avoid.",
        og_title="Partners and referral links",
        og_sub="Micro-task and rewards sites, with honest notes on earnings and safety.",
        og_tag="Partners",
    ),
    "/privacy": dict(
        file="privacy.html", kind="page", crumb="Privacy and terms",
        title="Privacy and Terms | ChaNaKu",
        desc="What ChaNaKu stores, what leaves your browser, which third parties are involved and the simple rules for using the tools and games.",
        og_title="Privacy and terms",
        og_sub="What stays on your device and which features use other services.",
        og_tag="Privacy",
    ),
}

# ---------------------------------------------------------------------------------------------
# Tools  (name / desc / category come from js/tools-data.js)
# ---------------------------------------------------------------------------------------------
TOOLS = {
    "word-counter": dict(
        title="Word Counter: Count Words, Characters and Reading Time",
        desc="Free online word counter. Count words, characters, sentences, paragraphs and reading time as you type, and see your most used words. Runs in your browser.",
        features=["Word count", "Character count with and without spaces", "Sentence and paragraph count", "Reading time", "Most used words"],
        about=[
            "Paste an essay, caption, script or description and the word counter updates as you type. It shows words, characters with and without spaces, sentences, paragraphs and an estimated reading time, so you can check a limit in seconds.",
            "The most used words list helps you spot repetition. Short words and common filler words are left out so the list shows the words that matter.",
        ],
        steps=[
            "Type or paste your text into the box.",
            "Read the live counts for words, characters, sentences, paragraphs and reading time.",
            "Check the most used words to find repeated terms, then use Clear text to start again.",
        ],
        faq=[
            ("How is the reading time worked out?", "It assumes an average reading speed of 200 words per minute and shows the result in minutes."),
            ("Are spaces counted as characters?", "Both numbers are shown: characters including spaces and characters without spaces, so you can match whichever limit you are working to."),
            ("What does the most used words list leave out?", "Short words and common filler words are skipped so the list shows the words that carry meaning."),
            ("Is my text saved or uploaded?", "No. Counting happens in your browser, and the text is never sent to a server or stored."),
        ],
    ),
    "case-converter": dict(
        title="Case Converter: UPPER, lower, Title, camel and snake case",
        desc="Free case converter. Switch text between UPPER CASE, lower case, Title Case, Sentence case, camelCase, snake_case and kebab-case instantly in your browser.",
        features=["UPPER CASE", "lower case", "Title Case", "Sentence case", "camelCase", "snake_case", "kebab-case"],
        about=[
            "Type or paste text and switch it between seven styles. Writers use it to fix headings and captions, and developers use it to turn a phrase into a variable name, a file name or a URL slug.",
            "The result updates as you type, and one click copies it. Your text stays in the browser.",
        ],
        steps=[
            "Paste or type your text into the box.",
            "Choose a style: UPPER CASE, lower case, Title Case, Sentence case, camelCase, snake_case or kebab-case.",
            "Copy the result with the Copy result button.",
        ],
        faq=[
            ("What is the difference between camelCase, snake_case and kebab-case?", "camelCase joins words and capitalises each one after the first (myVariableName). snake_case joins them with underscores (my_variable_name). kebab-case joins them with hyphens (my-variable-name), which is the usual style for URLs and CSS class names."),
            ("Does Title Case skip small words like \"of\" and \"the\"?", "No. This tool capitalises every word, so small words are capitalised too. Edit them by hand if your style guide keeps them lowercase."),
            ("How does it handle acronyms such as XMLHttpRequest?", "Acronyms are split sensibly, so XMLHttpRequest becomes xml_http_request in snake_case."),
            ("Is my text uploaded anywhere?", "No. The conversion runs in your browser and nothing is sent or saved."),
        ],
    ),
    "password-generator": dict(
        title="Password Generator: Strong Random Passwords Online",
        desc="Free password generator that uses your browser's secure random numbers. Choose a length from 8 to 64, pick character types and check strength. Nothing is saved.",
        features=["Length from 8 to 64 characters", "Lowercase, uppercase, numbers and symbols", "Leave out look-alike characters", "Strength meter", "One-click copy"],
        about=[
            "Generate a strong random password in one click. Choose the length and which character types to include, and the strength meter shows roughly how many bits of entropy you get.",
            "Passwords are created in your browser with the Web Crypto API and are never sent anywhere or saved. Use a different password for every account, ideally with a password manager.",
        ],
        steps=[
            "Pick a length with the slider, from 8 to 64 characters.",
            "Tick the character types you want: lowercase, uppercase, numbers and symbols.",
            "Press Generate new, check the strength meter, then use Copy password.",
        ],
        faq=[
            ("How are the passwords generated?", "With crypto.getRandomValues, the secure random number generator built into your browser. They are not made on a server."),
            ("How long should a password be?", "Longer is stronger. For most accounts 16 characters is a good start, and for important accounts such as email or banking use 20 or more and store it in a password manager."),
            ("What does \"Leave out look-alikes\" do?", "It removes characters that are easy to confuse when you read or type them, such as O, 0, l, 1 and I."),
            ("Does ChaNaKu see or store the passwords I generate?", "No. The password only exists in your browser tab until you copy it or close the page."),
        ],
    ),
    "json-formatter": dict(
        title="JSON Formatter and Validator: Format, Minify, Check",
        desc="Free online JSON formatter and validator. Beautify or minify JSON, sort keys, choose the indentation and see the exact error position. Runs in your browser.",
        features=["Format and beautify JSON", "Minify JSON", "Validate JSON with error location", "Sort keys A to Z", "Choose indentation"],
        about=[
            "Paste JSON and press Format to make it readable, or Minify to squeeze out the whitespace. If the JSON is invalid, the tool shows where the problem is so you can fix it quickly.",
            "Everything is checked in your browser, so API responses and config files are not uploaded.",
        ],
        steps=[
            "Paste your JSON into the box.",
            "Choose an indent size and, if you want, tick Sort keys A to Z.",
            "Press Format or Minify, then copy the result.",
        ],
        faq=[
            ("Why does the formatter say my JSON is invalid?", "Only strict JSON is accepted: keys and strings need double quotes, trailing commas are not allowed and comments are not part of JSON. The error message points to where parsing failed."),
            ("What does Minify do?", "It removes all unnecessary spaces and line breaks so the JSON takes the fewest characters."),
            ("What does Sort keys A to Z do?", "It orders the keys of every object alphabetically, which makes two JSON files easier to compare."),
            ("Is my JSON uploaded?", "No. It is parsed and formatted in your browser and is not sent to any server."),
        ],
    ),
    "base64": dict(
        title="Base64 Encoder and Decoder with UTF-8 and URL-safe Mode",
        desc="Free Base64 encoder and decoder. Convert text to Base64 and back with proper UTF-8 support and an optional URL-safe mode. Everything happens in your browser.",
        features=["Encode text to Base64", "Decode Base64 to text", "UTF-8 safe for emoji and non-Latin text", "URL-safe Base64 option"],
        about=[
            "Encode text as Base64 or decode it back in one step. The tool handles UTF-8 properly, so emoji and non-Latin scripts survive the round trip.",
            "Tick URL-safe to get Base64 that can sit in a URL or a token, and decoding accepts both the standard and the URL-safe form.",
        ],
        steps=[
            "Paste text, or a Base64 string, into the box.",
            "Tick URL-safe Base64 if you need to use the result in a URL.",
            "Press Encode or Decode, then copy the result.",
        ],
        faq=[
            ("Is Base64 a kind of encryption?", "No. Base64 is an encoding, not encryption. Anyone can decode it, so never use it to hide passwords or other secrets."),
            ("What is URL-safe Base64?", "It swaps the + and / characters for - and _ and drops the = padding, so the result can be used safely inside a URL."),
            ("Does it work with emoji and non-English text?", "Yes. Text is converted with UTF-8 before encoding, so characters outside basic English are preserved."),
            ("Is my text sent to a server?", "No. Encoding and decoding happen in your browser."),
        ],
    ),
    "image-compressor": dict(
        title="Image Compressor: Shrink JPG, PNG and WebP Online",
        desc="Compress JPG, PNG and WebP images in your browser. Set the quality and maximum width, convert to JPEG or WebP and download. Your images are never uploaded.",
        features=["Compress JPG, PNG and WebP", "Quality slider", "Resize by maximum width", "Convert to JPEG or WebP", "No upload"],
        about=[
            "Make photos and screenshots smaller so pages load faster and uploads and emails fit within limits. Pick a quality, an optional maximum width and an output format, then download the result.",
            "The image is processed on your device with the browser's canvas, so it is never uploaded to a server.",
        ],
        steps=[
            "Choose an image or drop it onto the box.",
            "Set the quality, the maximum width in pixels and the output format.",
            "Compare the original and compressed sizes, then download the compressed image.",
        ],
        faq=[
            ("Is my image uploaded?", "No. Compression happens on your device, and the file never leaves your browser."),
            ("Why does a PNG not get much smaller when I lower the quality?", "PNG is lossless, so the quality setting is ignored. Choose JPEG or WebP for the biggest savings."),
            ("What quality should I choose?", "75% is a good starting point for photos. Lower it for a smaller file and check that the result still looks right."),
            ("What happens to transparent areas?", "JPEG has no transparency, so transparent areas become white. Use WebP or keep PNG if you need to keep them."),
        ],
    ),
    "image-gen": dict(
        title="Free AI Image Generator: Create Art from a Text Prompt",
        desc="Free AI image generator. Describe what you want, choose a shape and a model such as Flux, Flux Realism, Flux Anime or Turbo, and generate images in seconds.",
        features=["Text to image", "Square, landscape, portrait and wide formats", "Flux, Flux Realism, Flux Anime and Turbo models", "No ChaNaKu account needed"],
        about=[
            "Type a description of the picture you want, choose a format and a model, and generate AI art for thumbnails, avatars, wallpapers and ideas.",
            "Images are made by Pollinations AI. Your prompt is sent to their servers to generate the picture, so do not include private information in it.",
        ],
        steps=[
            "Describe the image you want in the prompt box.",
            "Choose a shape (square, landscape, portrait or wide) and a model.",
            "Press Generate, then download the image you like.",
        ],
        faq=[
            ("Who generates the images?", "Pollinations AI. ChaNaKu sends your prompt to their service and shows the result."),
            ("Do I need an account?", "You do not need a ChaNaKu account to generate images."),
            ("Which model should I pick?", "Flux is the default and works for most prompts. Flux Realism suits photo-style results, Flux Anime suits anime art and Turbo is the fastest."),
            ("Is my prompt private?", "Your prompt is sent to Pollinations to create the image, so treat it as public and keep personal details out of it."),
        ],
    ),
    "video-gen": dict(
        title="Free AI Video Generator: Text to Video with Wan 2.1",
        desc="Generate a short AI video from a text prompt for free. Choose a resolution and seed, powered by Wan 2.1 on Hugging Face. No account needed, expect 1 to 5 minutes.",
        features=["Text to video", "Five resolutions including portrait for Reels and TikTok", "Seed control", "MP4 download", "No account needed"],
        about=[
            "Describe a scene and the AI video generator makes a short clip of about five seconds. Pick landscape, portrait, square or other sizes, set a seed to repeat a look, and download the MP4.",
            "Videos are made by the Wan 2.1 model running on Hugging Face. Generation takes one to five minutes depending on the queue, and prompts go directly to the model.",
        ],
        steps=[
            "Write a prompt describing the scene.",
            "Choose a resolution and a seed.",
            "Press Generate video, wait for the model, then watch it and download the MP4.",
        ],
        faq=[
            ("How long does it take to make a video?", "Usually one to five minutes, depending on how busy the model queue is."),
            ("How long are the videos?", "Clips are about five seconds long."),
            ("Do I need to sign up?", "No account is needed."),
            ("Does ChaNaKu store my prompts or videos?", "No. Prompts go directly to the model, and ChaNaKu does not store them or the videos."),
        ],
    ),
    "youtube-thumbnail": dict(
        title="YouTube Thumbnail Grabber: Get Any Video Thumbnail",
        desc="Paste a YouTube link to open its thumbnail in every available size, including full HD when the video has one. Free, with no sign-up and nothing to install.",
        features=["Thumbnails in every available size", "Works with youtu.be, Shorts, embed and live links", "No sign-up"],
        about=[
            "Paste a YouTube video link and the grabber shows every thumbnail size that exists for that video. Open one at full size, then right-click or long-press it to save.",
            "Thumbnails belong to their creators, so only use ones you have the right to use.",
        ],
        steps=[
            "Copy the link of a YouTube video, Short or live stream.",
            "Paste it into the box and press Get thumbnails.",
            "Open the size you want, then right-click or long-press the image to save it.",
        ],
        faq=[
            ("Which links does it accept?", "Normal watch links, youtu.be short links, Shorts, embed and live links."),
            ("Why is the full HD size missing for some videos?", "YouTube does not create a full HD thumbnail for some older videos, so only sizes that exist are shown."),
            ("How do I save the thumbnail?", "Open the size you want, then right-click it (or long-press on a phone) and choose to save the image."),
            ("Can I reuse any thumbnail I find?", "Only if you have the right to. Thumbnails belong to the video creators, so ask for permission or use your own."),
        ],
    ),
    "youtube-tags": dict(
        title="YouTube Tag Cleaner: Remove Duplicates, Fit 500 Characters",
        desc="Clean up YouTube tags: remove duplicates, make them lowercase, trim to the 500 character limit and copy ready-made hashtags for your description. Free and private.",
        features=["Remove duplicate tags", "Lowercase option", "500 character counter", "Trim to fit", "Hashtag list for the description"],
        about=[
            "Paste your tags separated by commas or on separate lines and the cleaner removes duplicates, empty entries and leading # symbols. A live counter shows how much of the 500 character limit you have used.",
            "If you are over the limit, Trim to fit drops tags from the end, and you can copy the first 15 hashtags for your video description.",
        ],
        steps=[
            "Paste your tags, separated by commas or one per line.",
            "Press Clean tags, and tick lowercase if you want all tags in lowercase.",
            "If you are over the limit, press Trim to fit, then copy the tags or the hashtags.",
        ],
        faq=[
            ("What is the YouTube tag limit?", "YouTube allows about 500 characters of tags per video. Commas count, and tags with spaces count two extra characters for the quotes, so the counter is a close estimate."),
            ("How many hashtags can a video have?", "YouTube ignores all hashtags in a video if there are more than 15, so the tool lists only the first 15."),
            ("Does it remove duplicate tags?", "Yes. Duplicates, empty entries and leading # symbols are removed when you press Clean tags."),
            ("Are my tags stored?", "No. Everything runs in your browser."),
        ],
    ),
    "giveaway-picker": dict(
        title="Giveaway Winner Picker: Random Name Picker Wheel",
        desc="Free giveaway winner picker with a spinning names wheel. Paste or import names, pick Classic, Last Standing or Top N and export the winners. Online mode too.",
        features=["Clean names-only spinning wheel", "Classic, Last Standing and Top N modes", "Winners list under the wheel with copy and CSV download", "Import names from CSV or text", "Themes including PUBG, Clash of Clans, Minecraft and Among Us", "Full screen mode with keyboard shortcuts", "Online giveaways with a join link, QR code and live wheel"],
        about=[
            "Paste or import a list of names, choose a mode and a theme, add a prize if you like, and spin the wheel. The winner is announced with confetti and added to the winners list under the wheel, which you can copy or download as a CSV file. Full screen mode makes it easy to share on a stream or a call.",
            "Want people to join themselves? The Go button creates an online giveaway with a join page, a link and a QR code, and the wheel fills up as entries come in. A free account is needed to host one; people who enter do not need one.",
        ],
        steps=[
            "Paste, type or import the names, separated by commas or on separate lines.",
            "Choose a mode and a theme, and add a prize if you want one shown with the winner. A window asks for this the first time you press Spin or Full screen, and the Game tab has the same options.",
            "Press Spin (or the space bar). The winner is shown and listed under the wheel, and can be removed from the wheel for the next round.",
        ],
        faq=[
            ("Is the winner chosen fairly?", "Yes. The winner is picked with a secure random generator before the wheel moves, and the wheel then lands on that name."),
            ("What do the modes mean?", "Classic picks one winner per spin. Last Standing eliminates names round after round until only one is left. Top N picks a set number of winners one after another."),
            ("Are the names uploaded?", "Not when you use the picker on its own: the list stays in your browser. Online mode is separate and only starts when you press Go."),
            ("Can people join my giveaway with a link?", "Yes. The Go button creates an online giveaway with a join page, a link and a QR code. You can set a prize, a number of winners, an end time and rules, then draw on the live wheel. You need a free ChaNaKu account to host it; people joining do not."),
            ("Can I save the winners?", "Yes. The winners list under the wheel can be copied to the clipboard or downloaded as a CSV file."),
            ("Can I remove duplicate names?", "Yes. Turn on Remove duplicates in the Options tab, and you can also choose whether a winner leaves the wheel."),
        ],
    ),
}

# ---------------------------------------------------------------------------------------------
# Games  (name / desc / tag come from js/games-data.js)
# ---------------------------------------------------------------------------------------------
GAMES = {
    "snake": dict(
        title="Snake Game: Play Free Retro Snake Online | ChaNaKu",
        desc="Play the classic Snake game free in your browser. Choose Classic or Endless mode, speed and colours, and steer with arrows, WASD or a swipe. No download needed.",
        genre="Arcade",
        about=[
            "A classic snake game on a retro LCD screen. Eat the food, grow longer and avoid the walls and your own tail. Classic mode ends at the walls, while Endless lets the snake wrap around the edges.",
            "Pick a speed and a colour theme in Settings, and play on desktop or phone. Your best score for each mode is kept on your device.",
        ],
        steps=[
            "Press Start, then steer with the arrow keys or W, A, S and D. On a phone, swipe the board or use the arrow buttons.",
            "Eat the food to grow and score points. Space or P pauses and R restarts.",
            "Open Settings to change the speed, sound and colours, or to switch between Classic and Endless.",
        ],
        faq=[
            ("What is the difference between Classic and Endless?", "In Classic the game ends when you hit a wall. In Endless the snake wraps around to the other side, so only your own tail can end the run."),
            ("How do I play Snake on my phone?", "Swipe on the board to turn, or use the arrow buttons under it. You can hide the buttons in Settings."),
            ("Are my best scores saved?", "Yes, per mode, in this browser only. Nothing is uploaded, and clearing site data resets them."),
            ("Does it cost anything?", "No. The game is free, runs in your browser and needs no download or account."),
        ],
    ),
    "memory-match": dict(
        title="Memory Match Game: Flip Cards and Find Pairs Online",
        desc="Play a free memory card matching game in your browser. Three board sizes, fruit, animal and space card faces, and your best times saved on your device.",
        genre="Puzzle",
        about=[
            "Flip two cards at a time and find every matching pair in as few moves as you can. Matching pairs stay open and mismatches turn back over, so remember where each card is.",
            "Pick an Easy 4x3, Normal 4x4 or Hard 6x4 board, choose fruit, animal or space card faces and race your best time.",
        ],
        steps=[
            "Click or tap a card to flip it, then flip a second card.",
            "If the two cards match they stay open. If not, they turn back over, so remember them.",
            "Clear the board to unlock the next size, and try to beat your best time.",
        ],
        faq=[
            ("What board sizes are there?", "Easy is 4 by 3, Normal is 4 by 4 and Hard is 6 by 4 cards. Clear one size to move on to the next."),
            ("Can I change the card pictures?", "Yes. Open Settings and choose fruit, animals or space card faces."),
            ("Are my best times saved?", "Your best time for each board size is kept in this browser only, and nothing is uploaded."),
            ("Is the memory game free?", "Yes. It is free, needs no download or sign-up and works on phones and desktops."),
        ],
    ),
    "2048": dict(
        title="2048 Game: Play Free Online, No Download",
        desc="Play 2048 free in your browser. Slide and merge number tiles with the arrow keys, WASD or a swipe and chase your best score. No download or sign-up.",
        genre="Puzzle",
        about=[
            "Slide the number tiles and merge equal ones to build up to 2048. Each move slides every tile in one direction, two equal tiles that touch merge into one with double the value, and a new tile appears after every move.",
            "Use the arrow keys or W, A, S and D on a computer, or swipe on a phone. Your best score is kept on your device.",
        ],
        steps=[
            "Use the arrow keys or W, A, S and D, or swipe on the board, to slide all the tiles.",
            "When two tiles with the same number touch, they merge into one with their sum.",
            "Keep merging to reach 2048 before the board fills up. Press New game to start again.",
        ],
        faq=[
            ("How do you win 2048?", "Merge tiles until one shows 2048. You can keep playing afterwards to chase a higher score."),
            ("How do I play 2048 on a phone?", "Swipe on the board, or use the arrow buttons, which you can hide in Settings."),
            ("When is the game over?", "When the board is full and no two neighbouring tiles can merge."),
            ("Is my best score saved?", "Yes, in this browser only. Nothing is uploaded."),
        ],
    ),
    "tic-tac-toe": dict(
        title="Tic-tac-toe: Play the Computer on Easy or Hard",
        desc="Play tic-tac-toe against the computer for free. Choose easy or hard, decide who goes first and keep a running record. No download and no sign-up.",
        genre="Board game",
        about=[
            "Get three in a row before the computer does. Choose Easy for a relaxed game or Hard for a real challenge, and decide in Settings who goes first.",
            "A running record of your wins, the computer's wins and draws is kept on your device.",
        ],
        steps=[
            "Pick Easy or Hard.",
            "Click or tap a square to place your X. You play first unless you change it in Settings.",
            "Get three in a row to win, then press Next round to keep your record going.",
        ],
        faq=[
            ("Can the computer be beaten on Hard?", "No. Hard looks ahead, so it never loses. The best you can get against it is a draw."),
            ("How does Easy mode play?", "Easy plays random moves, so it is a good way to learn or to play casually."),
            ("Who goes first?", "You play first as X unless you change it in Settings."),
            ("Is my record saved?", "Your record of wins, losses and draws is kept in this browser only, and nothing is uploaded."),
        ],
    ),
    "cricket": dict(
        name="Cricket Legends",   # the page heading; js/games-data.js calls it "Cricket game"
        title="Cricket Legends: Free Browser Cricket Game",
        desc="Play Cricket Legends free in your browser: nine modes, five difficulty levels and twelve teams. Bat, bowl and field with ball physics on desktop or phone.",
        genre="Sports",
        about=[
            "Cricket Legends is a browser cricket game with nine modes, five difficulty levels and twelve teams. Win the toss, then bat, bowl and chase a target or defend one.",
            "Use the keyboard on a computer or the on-screen D-pad on a phone. No download or sign-up is needed.",
        ],
        steps=[
            "Choose a mode, a team and a difficulty, then win the toss.",
            "Batting: arrows aim and set line and length, and Space swings. Bowling: choose line and length, then press Space to bowl.",
            "Press P to pause and M to mute. On a phone, use the D-pad and the HIT button.",
        ],
        faq=[
            ("What are the controls?", "On a keyboard, the arrow keys aim and set line and length, Space swings or bowls, P pauses and M mutes. On phones, tap the D-pad."),
            ("How many modes and teams are there?", "Nine game modes, five difficulty levels and twelve teams."),
            ("Can I play it on my phone?", "Yes. The game has on-screen controls for touch screens."),
            ("Is the cricket game free?", "Yes. It is free and runs in your browser with no download or account."),
        ],
    ),
}

# ---------------------------------------------------------------------------------------------
# Extra copy for the hub pages and the home page
# ---------------------------------------------------------------------------------------------
HOME_FAQ = [
    ("Are ChaNaKu tools really free?", "Yes. Every tool and game is free to use, with no sign-up and nothing to install. The site is supported by advertising."),
    ("Is my text, password or image uploaded?", "No for the everyday tools. The word counter, case converter, password generator, JSON formatter, Base64 encoder, YouTube tag cleaner, image compressor and the giveaway picker work inside your browser. A few features, such as the AI generators and the YouTube thumbnail grabber, talk to other services, and the privacy page lists each one."),
    ("Do I need an account?", "No. An account is only needed if you want to host an online giveaway that people join with a link."),
    ("Which tools are there?", "Text tools (word counter, case converter), a password generator, creator tools (YouTube thumbnail grabber, YouTube tag cleaner, giveaway winner picker), image tools (image compressor, AI image generator, AI video generator) and developer tools (JSON formatter, Base64 encoder)."),
    ("Are there games too?", "Yes. You can play Snake, 2048, Memory match, Tic-tac-toe and a full Cricket game in your browser, and your scores stay on your device."),
]

HOME_COPY = [
    "ChaNaKu is a growing collection of free online tools and games for creators, gamers and developers. Count words with the <a href=\"/tools/word-counter\">word counter</a>, fix headings with the <a href=\"/tools/case-converter\">case converter</a>, and create strong logins with the <a href=\"/tools/password-generator\">password generator</a>.",
    "Creators can grab a thumbnail with the <a href=\"/tools/youtube-thumbnail\">YouTube thumbnail grabber</a>, tidy tags with the <a href=\"/tools/youtube-tags\">YouTube tag cleaner</a>, run a fair draw with the <a href=\"/tools/giveaway-picker\">giveaway winner picker</a> or shrink pictures with the <a href=\"/tools/image-compressor\">image compressor</a>. Developers have a <a href=\"/tools/json-formatter\">JSON formatter</a> and a <a href=\"/tools/base64\">Base64 encoder</a>, and there are <a href=\"/tools/image-gen\">AI image</a> and <a href=\"/tools/video-gen\">AI video</a> generators too.",
    "Taking a break? Play <a href=\"/games/snake\">Snake</a>, <a href=\"/games/2048\">2048</a>, <a href=\"/games/memory-match\">Memory match</a>, <a href=\"/games/tic-tac-toe\">Tic-tac-toe</a> or <a href=\"/games/cricket\">Cricket</a>. Everything runs in your browser, so there is nothing to install.",
]

TOOLS_HUB_COPY = [
    "These tools run in your browser, so your text, passwords and images stay on your device. Pick a tool below, or press Ctrl K (Cmd K on a Mac) to search the whole site.",
]
TOOLS_HUB_FAQ = [
    ("Are these tools free?", "Yes. Every tool is free, with no sign-up and nothing to install."),
    ("Is my data uploaded to a server?", "For the text, password, JSON, Base64, tag, image compression and giveaway tools, no: they work inside your browser. The AI image and video generators send your prompt to the service that makes the result, and the YouTube thumbnail grabber loads public thumbnails from YouTube. The privacy page explains each case."),
    ("Can I use the tools on my phone?", "Yes. Every tool works on phones, tablets and computers."),
    ("How do I suggest a new tool?", "Send a message on Telegram or in the Discord server. Ideas are welcome."),
]
GAMES_HUB_COPY = [
    "Every game runs in your browser with no download and no sign-up, on desktop and on phones. Settings, sound and best scores stay on your device.",
]
GAMES_HUB_FAQ = [
    ("Are the games free?", "Yes. All games are free to play and need no download or account."),
    ("Do the games work on a phone?", "Yes. They have touch controls, and most can also be played with swipes."),
    ("Are my scores saved?", "Best scores and settings are saved in your browser only. They are not uploaded, and clearing your browser data resets them."),
]
