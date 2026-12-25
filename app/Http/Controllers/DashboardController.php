<?php

namespace App\Http\Controllers;

use App\Models\AiGeneration;
use App\Models\Category;
use App\Models\ClientWebsite;
use App\Models\Content;
use App\Models\WorkflowLog;
use App\Services\AiWebsiteAgentService;
use Illuminate\View\View;

class DashboardController extends Controller
{
    public function index(): View
    {
        $totalContents = Content::count();
        $publishedCount = Content::where('status', Content::STATUS_PUBLISHED)->count();
        $inReviewCount = Content::where('status', Content::STATUS_IN_REVIEW)->count();
        $approvedCount = Content::where('status', Content::STATUS_APPROVED)->count();
        $draftCount = Content::where('status', Content::STATUS_DRAFT)->count();
        $archivedCount = Content::where('status', Content::STATUS_ARCHIVED)->count();
        $totalViews = (int) Content::sum('views_count');

        $totalClients = ClientWebsite::count();
        $liveClients = ClientWebsite::where('status', 'live')->count();
        $aiGenerationsCount = AiGeneration::count();
        $aiBuiltClients = ClientWebsite::whereNotNull('generated_html')->count();

        $statusBreakdown = [
            ['key' => 'published', 'label' => 'Published', 'count' => $publishedCount, 'tone' => 'emerald'],
            ['key' => 'approved', 'label' => 'Approved', 'count' => $approvedCount, 'tone' => 'cyan'],
            ['key' => 'in_review', 'label' => 'In Review', 'count' => $inReviewCount, 'tone' => 'amber'],
            ['key' => 'draft', 'label' => 'Draft', 'count' => $draftCount, 'tone' => 'slate'],
            ['key' => 'archived', 'label' => 'Archived', 'count' => $archivedCount, 'tone' => 'rose'],
        ];

        $allClients = ClientWebsite::withCount('contents')
            ->orderByDesc('is_featured')
            ->latest('updated_at')
            ->get();

        $recentClients = $allClients->take(5);

        $providerStatus = app(AiWebsiteAgentService::class)->getProviderStatus();
        $aiEngines = AiWebsiteAgentService::AI_ENGINES;

        $recentGenerations = AiGeneration::with('clientWebsite')
            ->latest()
            ->take(4)
            ->get();

        $recentLogs = WorkflowLog::with(['content', 'user'])
            ->latest()
            ->take(6)
            ->get();

        $metrics = [
            'clients' => $totalClients,
            'live_clients' => $liveClients,
            'ai_built_clients' => $aiBuiltClients,
            'ai_generations' => $aiGenerationsCount,
            'total_contents' => $totalContents,
            'published' => $publishedCount,
            'in_review' => $inReviewCount,
            'views' => $totalViews,
            'categories' => Category::count(),
            'publish_rate' => $totalContents > 0 ? (int) round(($publishedCount / $totalContents) * 100) : 0,
        ];

        return view('dashboard', compact(
            'metrics',
            'statusBreakdown',
            'allClients',
            'recentClients',
            'recentGenerations',
            'recentLogs',
            'providerStatus',
            'aiEngines'
        ));
    }

    public function architecture(): View
    {
        $stats = [
            'client_websites' => ClientWebsite::count(),
            'ai_generations' => AiGeneration::count(),
            'contents' => Content::count(),
            'categories' => Category::count(),
            'workflow_logs' => WorkflowLog::count(),
        ];

        return view('architecture', compact('stats'));
    }
}
