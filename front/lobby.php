<?php
/*
Template Name: School Template
 */

use FutureLMS\classes\Course;
use FutureLMS\classes\Diploma;
use FutureLMS\classes\ProgressManager;
use FutureLMS\classes\Settings;
use FutureLMS\classes\Student;
use FutureLMS\FutureLMS;

$post = get_post();

$user = wp_get_current_user();

$schoolPage = Settings::get('default_lobby_page');

if (isset($_GET["pg"])) {
  $schoolPage = $_GET["pg"];
}

$currentUrl = wp_unslash(esc_url_raw(add_query_arg(null, null)));
$urls = [
  "my_courses" => add_query_arg('pg', 'mycourses', $currentUrl),
  "available_courses" => add_query_arg('pg', 'courses', $currentUrl)
];

?>
<div class="container school-container lobby">
		<div class="row page-content">
			<div class="col-lg-12 main-content">
        <div class="school-header">
          <div class="school-header-greeting">
            <span class="hello"><?php echo sprintf(__('Hey %s','future-lms'), $user->data->display_name); ?>,</span>
            <a class="hello-back" href="/"><?php _e('Back to site &larr;','future-lms');?></a>
          </div>
          <div class="school-header-nav">
            <span class="tabs">
              <a class="<?php echo $schoolPage === "mycourses" ? "selected" : ""; ?>" href="<?php echo $urls["my_courses"]; ?>"><?php _e('My courses','future-lms');?></a>
              <span class="divider">&nbsp;</span>
              <a class="<?php echo $schoolPage === "courses" ? "selected" : ""; ?>" href="<?php echo $urls["available_courses"]; ?>"><?php _e('Course store','future-lms');?></a>
              <?php
              // Tabs the site adds to the lobby, slug => label. The page behind
              // a tab is rendered on the future-lms/lobby_page action below.
              // A tab can instead be a link out of the lobby:
              // slug => ['label' => ..., 'url' => ..., 'icon' => '<svg…>' (optional)].
              foreach ((array) apply_filters('future-lms/lobby_tabs', [], $user) as $tabSlug => $tab):
                $tabUrl = is_array($tab) ? ($tab['url'] ?? '') : '';
                $tabLabel = is_array($tab) ? ($tab['label'] ?? '') : $tab; ?>
              <span class="divider">&nbsp;</span>
              <?php if ($tabUrl): ?>
              <a href="<?php echo esc_url($tabUrl); ?>" title="<?php echo esc_attr($tabLabel); ?>" class="tab-link <?php echo esc_attr($tabSlug); ?>-link"><?php echo $tab['icon'] ?? ''; ?> <?php echo esc_html($tabLabel); ?></a>
              <?php else: ?>
              <a class="<?php echo $schoolPage === $tabSlug ? "selected" : ""; ?>" href="<?php echo esc_url(add_query_arg('pg', $tabSlug, $currentUrl)); ?>"><?php echo esc_html($tabLabel); ?></a>
              <?php endif; ?>
              <?php endforeach; ?>
            </span>
          </div>
        </div>
        <div class="school-courses">
        <?php
//get all posts of type course, where post is publised
$courses = new Course();

$student = new Student($user->ID);

$attending_courses = [];
$available_courses = [];

while ($obj = $courses->fetch()) {
  $course = new Course($obj);
  if ($student->is_attending_course($course->raw("ID"))) {
    $attending_courses[] = $course;
  } else {
    //cast BaseObject to Course
    if ($course->has_tag('hidden')) {
      continue;
    }
    $available_courses[] = $course;
  }
}
?>
<?php
// Compute progress for attending courses (used for diploma eligibility)
$courseIds = array_map(function ($c) { return (int) $c->raw("ID"); }, $attending_courses);
$progressData = [];
if (!empty($courseIds)) {
  $courseTree = Course::get_courses_tree($courseIds);
  foreach ($courseIds as $cid) {
    $p = ProgressManager::getCourseProgress($user->ID, $cid, $courseTree);
    $progressData[$cid] = $p['percent'] ?? 0;
  }
}

switch ($schoolPage) {
case "mycourses":
  FutureLMS::get_template_part("my_courses.php", [
    'attending_courses' => $attending_courses,
    'student' => $student,
    'progressData' => $progressData,
  ]);
  break;
case "courses":
  FutureLMS::get_template_part("available_courses.php", [
    'available_courses' => $available_courses
  ]);
  break;
case "course-details":
  $course = new Course($_POST["course_id"] ?? 0);
  FutureLMS::get_template_part("course_details.php", [
    'course' => $course
  ]);
  break;
default:
  // a page the site added through future-lms/lobby_tabs
  do_action('future-lms/lobby_page', $schoolPage, $user);
  break;
}
?>
        </div><!-- school courses -->
        <!-- Footer (help-center link + disclaimer) is rendered by the
             theme's footer-school.php so the lobby and lesson pages share
             a single visual footer instead of stacking two. -->
			</div> <!-- main content -->
		</div> <!-- page-content -->
	</div>