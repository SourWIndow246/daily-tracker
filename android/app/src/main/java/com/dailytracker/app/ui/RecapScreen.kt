package com.dailytracker.app.ui

import android.content.Intent
import android.net.Uri
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.scaleOut
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.dailytracker.app.DailyApp
import com.dailytracker.app.core.Snapshot
import com.dailytracker.app.core.key
import com.dailytracker.app.core.plusDays
import com.dailytracker.app.core.todayKey
import com.dailytracker.app.logic.*
import com.dailytracker.app.phone.recapPicture
import java.time.YearMonth
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/** The way in: on Trends, and on Today while a new month is young. */
@Composable
fun RecapCard(month: String, line: String, open: (String) -> Unit) = Row(
    Modifier.fillMaxWidth().paper().clickable(role = Role.Button) { open("Recap:$month") }.padding(14.dp),
    verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(13.dp),
) {
    Box(Modifier.size(42.dp).clip(MaterialTheme.shapes.medium).background(MaterialTheme.colorScheme.primary.copy(alpha = 0.12f)), contentAlignment = Alignment.Center) {
        Icon(Lines.Sparkles, null, Modifier.size(21.dp), tint = MaterialTheme.colorScheme.primary)
    }
    Column(Modifier.weight(1f)) { Text("Your ${monthWord(month)}", style = MaterialTheme.typography.titleMedium); Muted(line) }
    Arrow()
}

/** The month in a few full-screen slides and a summary to share. Over everything, like the focus timer. */
@Composable
fun RecapOverlay(app: DailyApp, data: Snapshot, month: String?, onClose: () -> Unit) {
    // Kept while it closes, so it does not go blank on the way out.
    var shown by remember { mutableStateOf(month) }
    if (month != null) shown = month
    AnimatedVisibility(
        month != null, enter = fadeIn(tween(200)) + scaleIn(tween(320, easing = FastOutSlowInEasing), 0.92f, TransformOrigin(0.5f, 0.6f)),
        exit = fadeOut(tween(140)) + scaleOut(tween(140), 0.97f),
    ) {
        BackHandler(onBack = onClose)
        Box(Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background).pointerInput(Unit) { detectTapGestures { } }) {
            shown?.let { m ->
                val recap by produceState<Recap?>(null, m) {
                    value = withContext(Dispatchers.Default) {
                        val from = YearMonth.parse(m).atDay(1).key().plusDays(1 - AFFECTS_DAYS)
                        recapOf(data, m, todayKey(), affectsOf(data, from, YearMonth.parse(m).atEndOfMonth().key()).findings.firstOrNull())
                    }
                }
                recap?.let { Slides(app, it, data.settings.name, onClose) }
            }
        }
    }
}

@Composable
private fun Slides(app: DailyApp, recap: Recap, name: String, onClose: () -> Unit) {
    val count = recap.slides.size + 1
    val pager = rememberPagerState { count }
    val scope = rememberCoroutineScope()
    fun go(to: Int) { if (to in 0 until count) scope.launch { pager.animateScrollToPage(to, animationSpec = spring(dampingRatio = 0.95f, stiffness = 320f)) } }
    Column(Modifier.fillMaxSize().safeDrawingPadding()) {
        Row(Modifier.padding(start = 16.dp, end = 4.dp), verticalAlignment = Alignment.CenterVertically) {
            Row(Modifier.weight(1f)) {
                repeat(count) { i ->
                    val fill by animateFloatAsState(if (i <= pager.targetPage) 1f else 0f, tween(250), label = "bar")
                    Box(
                        Modifier.weight(1f).clickable(role = Role.Button) { go(i) }.clearAndSetSemantics { contentDescription = "Slide ${i + 1} of $count"; onClick { go(i); true } }.padding(horizontal = 2.dp, vertical = 22.dp).height(4.dp).clip(CircleShape).background(MaterialTheme.colorScheme.outlineVariant),
                    ) { Box(Modifier.fillMaxHeight().fillMaxWidth(fill.coerceIn(0f, 1f)).background(MaterialTheme.colorScheme.primary)) }
                }
            }
            IconButton(onClose) { Icon(Lines.Close, "Close recap", Modifier.size(22.dp)) }
        }
        HorizontalPager(pager, Modifier.weight(1f)) { i ->
            val here = pager.settledPage == i || pager.targetPage == i
            Box(
                // A tap on the left goes back, anywhere else goes on.
                Modifier.fillMaxSize().then(if (i < count - 1) Modifier.pointerInput(i) { detectTapGestures { go(if (it.x < size.width / 3f) i - 1 else i + 1) } } else Modifier),
                contentAlignment = Alignment.CenterStart,
            ) {
                Column(Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(horizontal = 28.dp, vertical = 16.dp)) {
                    if (i < count - 1) NumberSlide(recap.slides[i], recap.underBudget.takeIf { recap.slides[i].id == "money" }, here) else Summary(app, recap, name, here)
                }
            }
        }
    }
}

/** Lines come up one after another when their slide does. */
@Composable
private fun Rise(here: Boolean, order: Int, modifier: Modifier = Modifier, content: @Composable () -> Unit) {
    val move = mayMove()
    val up = remember { Animatable(0f) }
    LaunchedEffect(here) { if (here) { delay(60L + order * 50); up.animateTo(1f, tween(if (move) 350 else 150, easing = FastOutSlowInEasing)) } else up.snapTo(0f) }
    Box(modifier.graphicsLayer { alpha = up.value; if (move) translationY = (1f - up.value) * 14.dp.toPx() }) { content() }
}

@Composable
private fun NumberSlide(slide: Slide, under: Long?, here: Boolean) = Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
    val tone = categoryColor(slide.tone, isDarkNow())
    val move = mayMove()
    val up = remember { Animatable(if (move) 0f else 1f) }
    LaunchedEffect(here) { if (here && move) { up.snapTo(0f); delay(100); up.animateTo(1f, tween(700, easing = FastOutSlowInEasing)) } }
    Rise(here, 0) { Text(slide.kicker, color = tone, style = MaterialTheme.typography.titleSmall) }
    if (slide.id == "finding") Rise(here, 1) { Text(slide.big, Modifier.semantics { heading() }, style = MaterialTheme.typography.headlineLarge) }
    else Rise(here, 1) {
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            val size = if (slide.big.length > 9) 46 else if (slide.big.length > 5) 58 else 84
            Text(counting(slide.big, up.value), Modifier.clearAndSetSemantics { contentDescription = slide.big; heading() }, color = tone, style = MaterialTheme.typography.displaySmall.copy(fontSize = size.sp, lineHeight = (size + 4).sp, fontFeatureSettings = "tnum"), maxLines = 1, softWrap = false)
            Box(Modifier.width(96.dp).height(4.dp).graphicsLayer { scaleX = up.value; transformOrigin = TransformOrigin(0f, 0.5f) }.clip(CircleShape).background(tone))
        }
    }
    Rise(here, 2) { Text(slide.caption, style = MaterialTheme.typography.titleLarge) }
    if (under != null) Stamp("Under budget by ${money(under)}", tone, here)
    Rise(here, 3) { Text(slide.detail, color = MaterialTheme.colorScheme.onSurfaceVariant) }
}

/** Lands once the number has finished counting, like a rubber stamp. */
@Composable
private fun Stamp(text: String, tone: Color, here: Boolean) {
    val down = remember { Animatable(0f) }
    LaunchedEffect(here) { if (here) { delay(900); down.animateTo(1f, spring(dampingRatio = 0.5f, stiffness = 500f)) } else down.snapTo(0f) }
    Text(
        text, Modifier.graphicsLayer { rotationZ = -4f; alpha = down.value.coerceIn(0f, 1f); scaleX = 1.25f - 0.25f * down.value; scaleY = scaleX }.border(2.dp, tone, MaterialTheme.shapes.small).padding(horizontal = 12.dp, vertical = 6.dp),
        color = tone, fontWeight = FontWeight.SemiBold,
    )
}

private fun titleOf(recap: Recap, name: String) = name.trim().let { if (it.isEmpty()) "Your" else "$it’s" } + " ${monthWord(recap.month)}"

@Composable
private fun Summary(app: DailyApp, recap: Recap, name: String, here: Boolean) = Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
    val title = titleOf(recap, name)
    val c = MaterialTheme.colorScheme
    val save = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("image/png")) { uri: Uri? ->
        if (uri != null) app.scope.launch {
            try {
                checkNotNull(app.contentResolver.openOutputStream(uri, "w")).use { it.write(recapPicture(app, recap, title)) }
                app.say("Image saved")
            } catch (e: Exception) { app.say("The image could not be saved.") }
        }
    }
    val context = androidx.compose.ui.platform.LocalContext.current
    val scope = rememberCoroutineScope()
    Rise(here, 0) { Text("That was your ${monthWord(recap.month)}", color = c.primary, style = MaterialTheme.typography.titleSmall) }
    Rise(here, 1) { Text(title, Modifier.semantics { heading() }, style = MaterialTheme.typography.headlineLarge) }
    Rise(here, 2) {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Column(Modifier.fillMaxWidth().clip(MaterialTheme.shapes.medium).background(c.surfaceVariant).padding(14.dp)) {
                Muted("Days logged")
                Row {
                    Text("${recap.daysLogged}", Modifier.alignByBaseline(), color = c.primary, style = MaterialTheme.typography.headlineLarge)
                    Muted("of ${YearMonth.parse(recap.month).lengthOfMonth()}", Modifier.alignByBaseline().padding(start = 6.dp))
                }
            }
            recap.tiles.take(6).chunked(2).forEach { two ->
                Row(Modifier.height(IntrinsicSize.Min), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    two.forEach { (label, value) ->
                        Column(Modifier.weight(1f).fillMaxHeight().clip(MaterialTheme.shapes.medium).background(c.surfaceVariant).padding(14.dp)) { Muted(label); Text(value, style = MaterialTheme.typography.titleLarge) }
                    }
                    if (two.size == 1) Spacer(Modifier.weight(1f))
                }
            }
        }
    }
    Rise(here, 3) {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Button({
                scope.launch {
                    try {
                        val uri = withContext(Dispatchers.IO) { com.dailytracker.app.phone.sharedPicture(app, "daily-${recap.month}.png", recapPicture(app, recap, title)) }
                        val send = Intent(Intent.ACTION_SEND).setType("image/png").putExtra(Intent.EXTRA_STREAM, uri).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                        send.clipData = android.content.ClipData.newRawUri(title, uri)
                        context.startActivity(Intent.createChooser(send, title))
                    } catch (e: Exception) { app.say("The image could not be made.") }
                }
            }, Modifier.fillMaxWidth()) { Label(Lines.Upload, "Share image") }
            OutlinedButton({ save.launch("daily-${recap.month}.png") }, Modifier.fillMaxWidth()) { Text("Save image") }
            Muted("The image has totals only. No journal words, nothing private.")
        }
    }
}
