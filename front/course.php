<?php

use FutureLMS\classes\BaseObject;

if ($_SERVER['REQUEST_METHOD'] !== 'POST'
  || !isset($_POST["course_id"])
  || !isset($_POST["class_id"])
  || !isset($_POST["lesson_id"])) {
  wp_redirect(home_url());
  exit;
}

$courseId = $_POST["course_id"];
$lessonId = $_POST["lesson_id"];
$course = BaseObject::factory("course", $courseId);
$lesson = BaseObject::factory("lesson", $lessonId);

$images_dir_url = plugin_dir_url(__DIR__) . "assets/images";

$seconds = (int) get_post_meta($courseId, 'course_counted_duration', true);
$minutes = floor($seconds / 60);
$remaining_seconds = $seconds % 60;
$hours = floor($minutes / 60);
$minutes = $minutes % 60;

$formatted_duration = '';
if ($hours > 0) {
  $formatted_duration = ($minutes > 0 || $remaining_seconds > 0)
  ? sprintf('%d ש׳ %d דק׳ %d שנ׳', $hours, $minutes, $remaining_seconds)
  : sprintf('%d ש׳', $hours);
} else if ($minutes > 0) {
  $formatted_duration = ($remaining_seconds > 0)
  ? sprintf('%d דק׳ %d שנ׳', $minutes, $remaining_seconds)
  : sprintf('%d דק׳', $minutes);
} else if ($seconds > 0) {
  $formatted_duration = sprintf('%d שנ׳', $seconds);
}

?>
<div
  class="school-container classroom"
  course-id="<?php echo $courseId; ?>"
  class-id="<?php echo $_POST["class_id"]; ?>"
  lesson-id="<?php echo $_POST["lesson_id"]; ?>">
  <div class="school-sidebar">
    <div class="sidebar-header">
      <span class="course-name">
        <?php echo esc_html($course->raw("name")); ?>
        <?php if (!empty($formatted_duration)) { ?>
          &nbsp;
          <span dir="rtl" class="course-duration">
            <?php echo esc_html($formatted_duration); ?>
          </span>
        <?php } ?>
      </span>
      <a href="/lobby" class="back-to-lobby" title="<?php _e('חזרה לאיזור תלמידים', 'future-lms'); ?>">
        <img src="<?php echo $images_dir_url; ?>/logout.svg?ver=<?php echo FUTURE_LMS_VERSION; ?>" alt="<?php _e('חזרה לאיזור תלמידים', 'future-lms'); ?>" />
      </a>
      <img class="course-options" src="<?php echo $images_dir_url; ?>/settings.svg?ver=<?php echo FUTURE_LMS_VERSION; ?>" />
      <img class="close-sidebar" alt="<?php _e("Close index","future-lms"); ?>" src="<?php echo $images_dir_url; ?>/close.svg?ver=<?php echo FUTURE_LMS_VERSION; ?>" />
    </div>
  </div>
  <div class="lesson">
    <div class="lesson-videos">
      <div class="lesson-videos-nav">
        <span class="current-lesson-title">
          <span class="lesson-title"><?php echo $lesson->raw("title"); ?></span>
          <button class="nav-lessons" type="button">
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="3.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M6.5 5H14v14H6.5A3.5 3.5 0 0 1 3 15.5v-7A3.5 3.5 0 0 1 6.5 5Z" fill="currentColor"/></svg>
            <span><?php _e("תוכן הקורס", "future-lms"); ?></span>
          </button>
        </span>
      </div>
      <div class="video-container"></div>
      <!-- One chip per video, filled by renderParts() on lessons with 2+ videos. -->
      <div class="lesson-parts-wrap">
        <div class="lesson-parts hidden"></div>
        <!-- Shown on the side that has more chips off screen. -->
        <button type="button" class="parts-arrow parts-arrow-left" data-scroll="-1" aria-label="<?php esc_attr_e('סרטונים נוספים', 'future-lms'); ?>"></button>
        <button type="button" class="parts-arrow parts-arrow-right" data-scroll="1" aria-label="<?php esc_attr_e('סרטונים נוספים', 'future-lms'); ?>"></button>
      </div>
    </div>
    <div class="lesson-materials">
      <span class="current-lesson-title show-no-videos">
        <span class="lesson-header">
          <span class="lesson-title"><?php echo $lesson->raw("title"); ?></span>
        </span>
        <button class="nav-lessons" type="button">
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="3.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M6.5 5H14v14H6.5A3.5 3.5 0 0 1 3 15.5v-7A3.5 3.5 0 0 1 6.5 5Z" fill="currentColor"/></svg>
            <span><?php _e("תוכן הקורס", "future-lms"); ?></span>
          </button>
      </span>
      <ul class="lesson-materials-nav">
        <li class="tab-indicator" aria-hidden="true"></li>
        <li class="selected" tab-id="content">מה נלמד בשיעור</li>
        <li tab-id="additional">חומרים ועזרים נלווים</li>
        <li tab-id="homework">משימות</li>
        <li tab-id="student-notes">הערות תלמיד</li>
        <li class="layout-toggle">
          <button type="button" class="layout-current" aria-haspopup="true" aria-expanded="false"
                  aria-label="<?php esc_attr_e("Screen layout", "future-lms"); ?>"><span class="layout-current-icon"></span><svg class="layout-chevron" viewBox="0 0 10 10" width="10" height="10" aria-hidden="true"><path d="M2 3.5 5 6.5 8 3.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
          <span class="layout-thumb" aria-hidden="true"></span>
          <span class="layout-options">
            <button type="button" class="layout-option" data-layout="video"
                    aria-label="<?php esc_attr_e("Video only", "future-lms"); ?>"><svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><rect x="2.75" y="3.75" width="14.5" height="12.5" rx="2" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M3.5 13.5 h13" stroke="currentColor" stroke-width="1.5"/><rect x="3.5" y="4.5" width="13" height="9" fill="currentColor" opacity=".35"/></svg><span class="layout-label"><?php esc_html_e("Video only", "future-lms"); ?></span></button>
            <button type="button" class="layout-option" data-layout="split"
                    aria-label="<?php esc_attr_e("Video and text", "future-lms"); ?>"><svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><rect x="2.75" y="3.75" width="14.5" height="12.5" rx="2" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M3.5 10 h13" stroke="currentColor" stroke-width="1.5"/><rect x="3.5" y="4.5" width="13" height="5.5" fill="currentColor" opacity=".35"/></svg><span class="layout-label"><?php esc_html_e("Video and text", "future-lms"); ?></span></button>
            <button type="button" class="layout-option" data-layout="text"
                    aria-label="<?php esc_attr_e("Text only", "future-lms"); ?>"><svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><rect x="2.75" y="3.75" width="14.5" height="12.5" rx="2" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M3.5 7 h13" stroke="currentColor" stroke-width="1.5"/><rect x="3.5" y="4.5" width="13" height="2.5" fill="currentColor" opacity=".35"/></svg><span class="layout-label"><?php esc_html_e("Text only", "future-lms"); ?></span></button>
          </span>
        </li>
      </ul>
      <button type="button" class="skip-lesson skip-lesson-floating hidden"><?php _e('דלג לשיעור הבא', 'future-lms'); ?></button>
      <div class="lesson-content-viewer"></div>
    </div>
    <!-- Module quiz. Takes over the whole .lesson area (videos + materials are
         hidden by .lesson.quiz-mode) because a quiz has no videos, no
         materials tabs and no notes — reusing the lesson chrome for it would
         just leave four dead tabs on screen. -->
    <div class="quiz-view">
      <div class="quiz-header">
        <span class="quiz-title"></span>
        <button class="nav-lessons" type="button">
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="3.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M6.5 5H14v14H6.5A3.5 3.5 0 0 1 3 15.5v-7A3.5 3.5 0 0 1 6.5 5Z" fill="currentColor"/></svg>
            <span><?php _e("תוכן הקורס", "future-lms"); ?></span>
          </button>
      </div>
      <div class="quiz-body"></div>
    </div>
  </div>
  </div>
</div>
<div class="classroom-loader" id="classroom-loader">
  <div class="classroom-loader-content">
    <div class="classroom-loader-spinner"></div>
    <div class="classroom-loader-text">טוען את השיעור...</div>
    <div class="classroom-loader-fallback" id="classroom-loader-fallback">
      <p>נראה שהטעינה לוקחת יותר מדי זמן</p>
      <button onclick="location.reload()">רענון העמוד</button>
      <button onclick="location.href='/lobby/?pg=mycourses'">חזרה ללובי</button>
    </div>
  </div>
</div>
<script src="https://player.vimeo.com/api/player.js"></script>