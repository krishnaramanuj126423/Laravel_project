<?php

namespace App\Http\Controllers;

use App\Models\Content;
use App\Models\WorkflowLog;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;

class ContentWorkflowController extends Controller
{
    public function submit(Request $request, Content $content): RedirectResponse
    {
        return $this->transition(
            $content,
            Content::STATUS_IN_REVIEW,
            'submitted',
            $request->string('note')->trim()->toString() ?: 'Submitted for editorial review.',
            ['submitted_at' => now()]
        );
    }

    public function approve(Request $request, Content $content): RedirectResponse
    {
        return $this->transition(
            $content,
            Content::STATUS_APPROVED,
            'approved',
            $request->string('note')->trim()->toString() ?: 'Approved by editorial reviewer.',
            [
                'approved_at' => now(),
                'reviewed_by' => Auth::id(),
            ]
        );
    }

    public function publish(Request $request, Content $content): RedirectResponse
    {
        return $this->transition(
            $content,
            Content::STATUS_PUBLISHED,
            'published',
            $request->string('note')->trim()->toString() ?: 'Published live to Website Content showcase.',
            [
                'published_at' => now(),
                'approved_at' => $content->approved_at ?: now(),
                'reviewed_by' => $content->reviewed_by ?: Auth::id(),
            ]
        );
    }

    public function reject(Request $request, Content $content): RedirectResponse
    {
        return $this->transition(
            $content,
            Content::STATUS_DRAFT,
            'rejected',
            $request->string('note')->trim()->toString() ?: 'Returned to Draft for further edits.',
            ['reviewed_by' => Auth::id()]
        );
    }

    public function archive(Request $request, Content $content): RedirectResponse
    {
        return $this->transition(
            $content,
            Content::STATUS_ARCHIVED,
            'archived',
            $request->string('note')->trim()->toString() ?: 'Archived from active publishing.',
            []
        );
    }

    public function restore(Request $request, Content $content): RedirectResponse
    {
        return $this->transition(
            $content,
            Content::STATUS_DRAFT,
            'restored',
            $request->string('note')->trim()->toString() ?: 'Restored from archive back to Draft.',
            []
        );
    }

    protected function transition(
        Content $content,
        string $targetStatus,
        string $action,
        string $note,
        array $attributes
    ): RedirectResponse {
        $fromStatus = $content->status;

        $content->update(array_merge(['status' => $targetStatus], $attributes));

        WorkflowLog::create([
            'content_id' => $content->id,
            'user_id' => Auth::id(),
            'from_status' => $fromStatus,
            'to_status' => $targetStatus,
            'action' => $action,
            'note' => $note,
        ]);

        $label = Content::STATUSES[$targetStatus]['label'] ?? ucfirst($targetStatus);

        return back()->with('success', "Workflow updated: “{$content->title}” is now {$label}.");
    }
}
